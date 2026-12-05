
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from urllib.parse import urlparse
from ipaddress import ip_address

from app.browser.automation import BrowserAutomation
from app.agent.planner import generate_plan


app = FastAPI(
    title="WebPilot API",
    description="AI-powered browser automation agent",
    version="6.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
    "http://localhost:5173",
    "https://webpilot-two.vercel.app"
],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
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


class BrowserRequest(BaseModel):
    url: str


class BrowserActionRequest(BaseModel):
    url: str
    action: str
    target: str | None = None
    amount: int = Field(default=600, ge=-3000, le=3000)


class AgentRequest(BaseModel):
    instruction: str = Field(min_length=5, max_length=2000)


def validate_url(url):

    parsed = urlparse(url)

    if parsed.scheme not in ["http", "https"] or not parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail="Enter a valid HTTP or HTTPS URL"
        )

    hostname = parsed.hostname.lower()

    if hostname in ["localhost", "localhost.localdomain"]:
        raise HTTPException(
            status_code=400,
            detail="Local addresses are not allowed"
        )

    try:
        address = ip_address(hostname)

        if not address.is_global:
            raise HTTPException(
                status_code=400,
                detail="Private or local IP addresses are not allowed"
            )

    except ValueError:
        pass

    return url


def validate_action_plan(actions):

    if not isinstance(actions, list) or not actions:
        raise HTTPException(
            status_code=400,
            detail="The plan contains no actions"
        )

    if len(actions) > 5:
        raise HTTPException(
            status_code=400,
            detail="Maximum 5 actions allowed"
        )

    for index, item in enumerate(actions):

        if not isinstance(item, dict):
            raise HTTPException(
                status_code=400,
                detail=f"Invalid action format at step {index + 1}"
            )

        action = item.get("action")

        if action not in ALLOWED_ACTIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported action at step {index + 1}"
            )

        if action in {"click_link", "click_button"}:

            target = item.get("target")

            if not isinstance(target, str) or not target.strip():
                raise HTTPException(
                    status_code=400,
                    detail=f"Missing target at step {index + 1}"
                )

        if action == "scroll":

            amount = item.get("amount", 600)

            if (
                not isinstance(amount, int)
                or isinstance(amount, bool)
                or not -3000 <= amount <= 3000
            ):
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid scroll amount at step {index + 1}"
                )


def perform_action(automation, action_plan):

    action = action_plan["action"]

    if action == "extract":

        return {
            "action": "extract",
            **automation.extract_content()
        }

    elif action == "click_link":

        return automation.click_link(
            action_plan["target"]
        )

    elif action == "click_button":

        return automation.click_button(
            action_plan["target"]
        )

    elif action == "scroll":

        return automation.scroll_page(
            action_plan.get("amount", 600)
        )

    elif action == "go_back":

        result = automation.go_back()

        if result["status"] != "success":
            raise ValueError(
                "There is no previous page in browser history"
            )

        return result

    elif action == "go_forward":

        result = automation.go_forward()

        if result["status"] != "success":
            raise ValueError(
                "There is no next page in browser history"
            )

        return result

    elif action == "reload":

        return automation.reload_page()

    else:

        raise ValueError(
            f"Unsupported action: {action}"
        )


def execute_browser_action(plan):

    validate_url(plan["url"])

    if plan["action"] not in ALLOWED_ACTIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported browser action"
        )

    if plan["action"] in {"click_link", "click_button"}:
        if not isinstance(plan.get("target"), str) or not plan["target"].strip():
            raise HTTPException(
                status_code=400,
                detail="A target is required for click actions"
            )

    automation = BrowserAutomation()

    try:

        automation.start()
        automation.navigate(plan["url"])

        action_result = perform_action(
            automation,
            plan
        )

        page_data = automation.extract_content()
        screenshot = automation.take_screenshot()

        return {
            "status": "success",
            "action_result": action_result,
            "page": page_data,
            "screenshot": screenshot
        }

    except HTTPException:
        raise

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=f"Browser execution failed: {str(error)}"
        )

    finally:
        automation.close()


def execute_multi_step_plan(plan):

    validate_url(plan["url"])

    actions = plan.get("actions")

    validate_action_plan(actions)

    automation = BrowserAutomation()

    action_results = []
    failed_step = None
    failure_reason = None
    finalization_errors = []

    try:

        automation.start()

        navigation_result = automation.navigate(
            plan["url"]
        )

        for index, action_plan in enumerate(actions):

            try:

                result = perform_action(
                    automation,
                    action_plan
                )

                action_results.append({
                    "step": index + 1,
                    "action": action_plan["action"],
                    "status": "success",
                    "result": result
                })

            except Exception as error:

                failed_step = index + 1
                failure_reason = str(error)

                action_results.append({
                    "step": index + 1,
                    "action": action_plan["action"],
                    "status": "failed",
                    "error": failure_reason
                })

                break

        page_data = None
        screenshot = None

        try:
            page_data = automation.extract_content()

        except Exception as error:
            finalization_errors.append({
                "operation": "extract_final_page",
                "error": str(error)
            })

        try:
            screenshot = automation.take_screenshot()

        except Exception as error:
            finalization_errors.append({
                "operation": "take_screenshot",
                "error": str(error)
            })

        completed_steps = sum(
            item["status"] == "success"
            for item in action_results
        )

        if failed_step is not None:

            execution_status = (
                "partial" if completed_steps > 0 else "failed"
            )

        elif finalization_errors:

            execution_status = "partial"

        else:

            execution_status = "success"

        return {
            "status": execution_status,
            "navigation": navigation_result,
            "completed_steps": completed_steps,
            "total_steps": len(actions),
            "failed_step": failed_step,
            "failure_reason": failure_reason,
            "action_results": action_results,
            "page": page_data,
            "screenshot": screenshot,
            "finalization_errors": finalization_errors
        }

    except HTTPException:
        raise

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=f"Multi-step execution failed: {str(error)}"
        )

    finally:
        automation.close()


@app.get("/")
def home():

    return {
        "message": "Welcome to WebPilot!",
        "status": "running",
        "version": "6.0.0"
    }


@app.get("/health")
def health():

    return {
        "status": "healthy",
        "project": "WebPilot",
        "version": "6.0.0"
    }


@app.post("/browser/run")
def run_browser(request: BrowserRequest):

    validate_url(request.url)

    automation = BrowserAutomation()

    try:

        automation.start()
        automation.navigate(request.url)

        result = automation.extract_content()
        screenshot = automation.take_screenshot()

        return {
            "status": "success",
            **result,
            "screenshot": screenshot
        }

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=f"Browser automation failed: {str(error)}"
        )

    finally:
        automation.close()


@app.post("/browser/action")
def browser_action(request: BrowserActionRequest):

    plan = {
        "url": request.url,
        "action": request.action,
        "target": request.target,
        "amount": request.amount
    }

    return execute_browser_action(plan)


@app.post("/agent/run")
def run_agent(request: AgentRequest):

    try:

        plan = generate_plan(
            request.instruction
        )

    except (RuntimeError, ValueError) as error:

        raise HTTPException(
            status_code=502,
            detail=f"AI planning failed: {str(error)}"
        )

    result = execute_multi_step_plan(plan)

    return {
        "status": result["status"],
        "agent": "WebPilot",
        "ai_model": "qwen3:4b",
        "instruction": request.instruction,
        "generated_plan": plan,
        "execution": result
    }
