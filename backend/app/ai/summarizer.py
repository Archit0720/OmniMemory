from app.ai.groq_client import client
from app.core.config import settings


class Summarizer:

    @staticmethod
    def summarize(text: str):

        completion = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {
                    "role": "system",
                    "content":
                    "You summarize documents professionally."
                },
                {
                    "role": "user",
                    "content": text
                }
            ],
            temperature=0.2,
            max_tokens=1500
        )

        return completion.choices[0].message.content