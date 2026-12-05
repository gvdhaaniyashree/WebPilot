
import json
import urllib.request
import urllib.error


OLLAMA_URL = "http://localhost:11434/api/chat"
MODEL = "qwen3:4b"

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
        }},
        {{
            "action": "scroll",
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
8. For extract, scroll, go_back, go_forward and reload, target must be null.
9. For scroll, use amount 600 unless the user specifies another amount.
10. For non-scroll actions, amount must be 600.
11. Use go_back when the user asks to return to the previous page.
12. Use go_forward when the user asks to move forward in browser history.
13. Use reload when the user asks to refresh the current page.
14. Return valid JSON only.
15. Do not include Markdown or explanations.
16. NEVER add an action that the user did not request.
17. Do not automatically add go_back or go_forward.
18. If the user asks to reload and extract, generate exactly:
    reload, extract.
19. If the user asks only to extract, generate exactly:
    extract.
20. Do not add extra actions to make the plan longer.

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
        "stream": False,
        "think": False,
        "format": "json",
        "options": {
            "temperature": 0
        }
    }

    data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        OLLAMA_URL,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    try:
        with urllib.request.urlopen(
            request,
            timeout=180
        ) as response:

            result = json.loads(
                response.read().decode("utf-8")
            )

        plan = json.loads(
            result["message"]["content"]
        )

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
        raise RuntimeError(
            f"Ollama returned HTTP error: {error.code}"
        )

    except urllib.error.URLError as error:
        raise RuntimeError(
            f"Ollama connection failed: {error}"
        )

    except (KeyError, json.JSONDecodeError) as error:
        raise RuntimeError(
            f"Invalid AI response: {error}"
        )
