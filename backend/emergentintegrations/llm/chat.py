import httpx
import logging

logger = logging.getLogger(__name__)

GEMINI_FALLBACK_MODELS = [
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash-8b",
]

GROQ_FALLBACK_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "mixtral-8x7b-32768",
]


class UserMessage:
    def __init__(self, text: str):
        self.text = text


class LlmChat:
    def __init__(self, api_key: str, session_id: str = "", system_message: str = ""):
        self.api_key = api_key
        self.session_id = session_id
        self.system_message = system_message
        self._provider = "groq"
        self._model = "llama-3.3-70b-versatile"

    def with_model(self, provider: str, model: str) -> "LlmChat":
        self._provider = provider
        self._model = model
        return self

    async def send_message(self, message: UserMessage) -> str:
        if self._provider == "groq":
            return await self._call_groq_with_fallback(message.text)
        if self._provider == "gemini":
            return await self._call_gemini_with_fallback(message.text)
        if self._provider == "anthropic":
            return await self._call_anthropic(message.text)
        raise ValueError(f"Unsupported provider: {self._provider}")

    async def _call_groq_with_fallback(self, text: str) -> str:
        models = GROQ_FALLBACK_MODELS if self._model in GROQ_FALLBACK_MODELS else [self._model] + GROQ_FALLBACK_MODELS
        last_err = None
        for model in models:
            try:
                result = await self._call_groq_model(model, text)
                if model != self._model:
                    logger.info(f"Groq fallback succeeded with model: {model}")
                return result
            except Exception as e:
                msg = str(e)
                if "429" in msg or "quota" in msg.lower() or "rate" in msg.lower():
                    logger.warning(f"Groq model {model} rate limited, trying next...")
                    last_err = e
                    continue
                raise
        raise Exception("429 quota exceeded on all Groq models") from last_err

    async def _call_groq_model(self, model: str, text: str) -> str:
        messages = []
        if self.system_message:
            messages.append({"role": "system", "content": self.system_message})
        messages.append({"role": "user", "content": text})

        body = {"model": model, "messages": messages, "max_tokens": 4096, "temperature": 0.7}
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json=body,
            )
            if response.status_code == 429:
                raise Exception(f"429 rate limited for {model}")
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]

    async def _call_gemini_with_fallback(self, text: str) -> str:
        models = GEMINI_FALLBACK_MODELS if self._model in GEMINI_FALLBACK_MODELS else [self._model] + GEMINI_FALLBACK_MODELS
        last_err = None
        for model in models:
            try:
                result = await self._call_gemini_model(model, text)
                if model != self._model:
                    logger.info(f"Gemini fallback succeeded with model: {model}")
                return result
            except Exception as e:
                msg = str(e)
                if "429" in msg or "quota" in msg.lower():
                    logger.warning(f"Gemini model {model} quota exceeded, trying next...")
                    last_err = e
                    continue
                raise
        raise Exception("429 quota exceeded on all Gemini models") from last_err

    async def _call_gemini_model(self, model: str, text: str) -> str:
        parts = []
        if self.system_message:
            parts.append({"text": self.system_message + "\n\n" + text})
        else:
            parts.append({"text": text})

        body = {"contents": [{"parts": parts}]}
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={self.api_key}"
        )
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, json=body)
            if response.status_code == 429:
                raise Exception(f"429 quota exceeded for {model}")
            response.raise_for_status()
            data = response.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]

    async def _call_anthropic(self, text: str) -> str:
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        body = {
            "model": self._model,
            "max_tokens": 4096,
            "messages": [{"role": "user", "content": text}],
        }
        if self.system_message:
            body["system"] = self.system_message

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers=headers,
                json=body,
            )
            if response.status_code == 429:
                raise Exception("429 quota exceeded")
            response.raise_for_status()
            data = response.json()
            return data["content"][0]["text"]
