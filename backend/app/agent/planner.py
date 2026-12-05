
import json
import os
import urllib.request
import urllib.error


GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

API_KEY = os.getenv("GROQ_API_KEY")

MODEL = os.getenv(
    "GROQ_MODEL",
    "qwen/qwen3.8-27b"
)

ALLOWED_ACTIONS = {
    "extract",
    "click_link",
    "click_button",
    "scroll",
    "go_back",
    "go_forward",
    "reload"
}

MAX_ACTIONS = 5


def generate_plan(user_instruction):

    if not API_KEY:
        raise RuntimeError("GROQ_API_KEY environment variable is missing")

    prompt = f"""
You are WebPilot, an AI browser automation planner.

Convert the user's instruction into a JSON browser automation plan.

Return ONLY JSON in this exact structure:

{{
    "url": "https://example.com",
    "actions": [
        {{
            "action": "extract",
            "target": null,
            "amount": 600
        }}
    ]
}}

Allowed actions:
- extract
- click_link
- click_button
- scroll
- go_back
- go_forward
- reload

Rules:
1. Never invent a URL.
2. Use the URL explicitly provided by the user.
3. If no URL is provided, return an empty URL.
4. Generate actions in the order requested.
5. Generate between 1 and 5 actions.
6. For click_link, provide the exact link text in target.
7. For click_button, provide the exact button text in target.
8. For other actions, target must be null.
9. For scroll, use amount 600 unless specified.
10. For non-scroll actions, amount must be 600.
11. Never add an action the user did not request.
12. Do not automatically add back or forward actions.
13. Reload and extract must generate exactly reload, extract.
14. Extract only must generate exactly extract.
15. Return valid JSON only.
16. Do not include Markdown or explanations.

User instruction: {user_instruction}
"""

    payload = {
        "model": MODEL,
        "messages": [
            {
                "role": "user",
                "content": prompt
            }
        ],
        "temperature": 0,
        "response_format": {
            "type": "json_object"
        },
        "reasoning_format": "hidden"
    }

    data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
    GROQ_URL,
    data=data,
    headers={
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
        "User-Agent": "WebPilot/1.0"
    },
    method="POST"
)
    try:
        with urllib.request.urlopen(
            request,
            timeout=90
        ) as response:

            result = json.loads(
                response.read().decode("utf-8")
            )

        content = result["choices"][0]["message"]["content"]

        plan = json.loads(content)

        if not isinstance(plan, dict):
            raise ValueError("AI returned an invalid plan")

        url = plan.get("url")

        if not isinstance(url, str) or not url.startswith(
            ("http://", "https://")
        ):
            raise ValueError(
                "A valid URL must be provided in the instruction"
            )

        actions = plan.get("actions")

        if not isinstance(actions, list) or not actions:
            raise ValueError("AI did not generate any actions")

        if len(actions) > MAX_ACTIONS:
            raise ValueError(
                f"A maximum of {MAX_ACTIONS} actions is allowed"
            )

        validated_actions = []

        for item in actions:

            if not isinstance(item, dict):
                raise ValueError("Invalid action format")

            action = item.get("action")

            if action not in ALLOWED_ACTIONS:
                raise ValueError(
                    f"Unsupported browser action: {action}"
                )

            target = item.get("target")

            if action in {"click_link", "click_button"}:

                if not isinstance(target, str) or not target.strip():
                    raise ValueError(
                        "A target is required for click actions"
                    )

            else:
                target = None

            amount = item.get("amount", 600)

            if action == "scroll":

                if not isinstance(amount, int) or isinstance(amount, bool):
                    raise ValueError(
                        "Scroll amount must be an integer"
                    )

                if not -3000 <= amount <= 3000:
                    raise ValueError(
                        "Scroll amount is out of range"
                    )

            else:
                amount = 600

            validated_actions.append({
                "action": action,
                "target": target,
                "amount": amount
            })

        return {
            "url": url,
            "actions": validated_actions
        }

    except urllib.error.HTTPError as error:

        error_body = error.read().decode(
            "utf-8",
            errors="replace"
        )

        raise RuntimeError(
            f"Groq API error {error.code}: {error_body[:500]}"
        )

    except urllib.error.URLError as error:

        raise RuntimeError(
            f"Groq connection failed: {error}"
        )

    except (
        KeyError,
        IndexError,
        TypeError,
        json.JSONDecodeError
    ) as error:

        raise RuntimeError(
            f"Invalid AI response: {error}"
        )
