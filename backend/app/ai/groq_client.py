from groq import Groq

from app.core.config import settings


class MissingGroqKeyError(RuntimeError):
    pass


class _LazyGroq:
    """Builds the Groq client on first use, so the API can start without a key."""

    _client = None

    def __getattr__(self, name):
        if self._client is None:
            if not settings.GROQ_API_KEY:
                raise MissingGroqKeyError(
                    "GROQ_API_KEY is not set. Add it to backend/.env "
                    "(see .env.example) to use summaries and chat."
                )
            self._client = Groq(api_key=settings.GROQ_API_KEY)
        return getattr(self._client, name)


client = _LazyGroq()
