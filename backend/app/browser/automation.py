
import socket
from urllib.parse import urlparse
from ipaddress import ip_address

from playwright.sync_api import (
    sync_playwright,
    TimeoutError as PlaywrightTimeoutError
)


class BrowserAutomation:

    def __init__(self):
        self.playwright = None
        self.browser = None
        self.context = None
        self.page = None

    # SECURITY: Check whether a URL points to a public destination.
    def is_safe_url(self, url):

        try:
            parsed = urlparse(url)

            if parsed.scheme not in ["http", "https"]:
                return False

            if not parsed.hostname:
                return False

            if parsed.username or parsed.password:
                return False

            hostname = parsed.hostname.lower().rstrip(".")

            if hostname in [
                "localhost",
                "localhost.localdomain"
            ] or hostname.endswith(".localhost") or hostname.endswith(".local"):
                return False

            port = parsed.port

            # Allow only standard web ports.
            if port is not None and port not in [80, 443]:
                return False

            # Check direct IP addresses.
            try:
                address = ip_address(hostname)

                return address.is_global

            except ValueError:
                pass

            # Resolve domain names and inspect every returned IP.
            resolved_addresses = socket.getaddrinfo(
                hostname,
                port or (443 if parsed.scheme == "https" else 80),
                type=socket.SOCK_STREAM
            )

            if not resolved_addresses:
                return False

            for address_info in resolved_addresses:

                resolved_ip = address_info[4][0]

                if not ip_address(resolved_ip).is_global:
                    return False

            return True

        except (ValueError, OSError):
            return False

    # SECURITY: Inspect every browser network request.
    def handle_request(self, route):

        request_url = route.request.url

        if self.is_safe_url(request_url):
            route.continue_()
        else:
            route.abort("blockedbyclient")

    def start(self):

        self.playwright = sync_playwright().start()

        self.browser = self.playwright.chromium.launch(
            headless=False
        )

        # Create a restricted browser context.
        self.context = self.browser.new_context(
            accept_downloads=False,
            permissions=[],
            service_workers="block"
        )

        # Apply request filtering to browser traffic.
        self.context.route(
            "**/*",
            self.handle_request
        )

        self.page = self.context.new_page()

        self.page.set_default_timeout(10000)

        self.page.set_default_navigation_timeout(30000)

        # Close unexpected popup tabs.
        self.page.on(
            "popup",
            lambda popup: popup.close()
        )

        return {
            "status": "success",
            "message": "Secure browser started successfully"
        }

    def navigate(self, url):

        if not self.is_safe_url(url):
            raise ValueError(
                "Navigation blocked: unsafe or private destination"
            )

        self.page.goto(
            url,
            wait_until="domcontentloaded",
            timeout=30000
        )

        return {
            "action": "navigate",
            "url": self.page.url,
            "title": self.page.title()
        }

    def click_link(self, text):

        old_url = self.page.url

        self.page.get_by_role(
            "link",
            name=text,
            exact=True
        ).first.click(timeout=10000)

        try:
            self.page.wait_for_url(
                lambda url: str(url) != old_url,
                timeout=5000
            )
        except PlaywrightTimeoutError:
            pass

        return {
            "action": "click_link",
            "target": text,
            "url": self.page.url,
            "navigation_detected": self.page.url != old_url
        }

    def click_button(self, text):

        old_url = self.page.url

        self.page.get_by_role(
            "button",
            name=text,
            exact=True
        ).first.click(timeout=10000)

        try:
            self.page.wait_for_url(
                lambda url: str(url) != old_url,
                timeout=5000
            )
        except PlaywrightTimeoutError:
            pass

        return {
            "action": "click_button",
            "target": text,
            "url": self.page.url,
            "navigation_detected": self.page.url != old_url
        }

    def go_back(self):

        response = self.page.go_back(
            wait_until="domcontentloaded",
            timeout=15000
        )

        return {
            "action": "go_back",
            "status": "success" if response else "no_previous_page",
            "url": self.page.url,
            "title": self.page.title()
        }

    def go_forward(self):

        response = self.page.go_forward(
            wait_until="domcontentloaded",
            timeout=15000
        )

        return {
            "action": "go_forward",
            "status": "success" if response else "no_next_page",
            "url": self.page.url,
            "title": self.page.title()
        }

    def reload_page(self):

        self.page.reload(
            wait_until="domcontentloaded",
            timeout=30000
        )

        return {
            "action": "reload",
            "url": self.page.url,
            "title": self.page.title()
        }

    def scroll_page(self, amount=600):

        self.page.evaluate(
            "(amount) => window.scrollBy(0, amount)",
            amount
        )

        return {
            "action": "scroll",
            "amount": amount
        }

    def extract_content(self):

        title = self.page.title()

        headings = self.page.locator("h1")

        heading = (
            headings.first.inner_text(timeout=5000)
            if headings.count() > 0
            else "No main heading found"
        )

        content = self.page.locator("body").inner_text(
            timeout=10000
        )

        return {
            "title": title,
            "heading": heading,
            "page_content": content[:4000],
            "url": self.page.url
        }

    def take_screenshot(self, path="webpilot_result.png"):

        self.page.screenshot(
            path=path,
            full_page=True
        )

        return path

    def close(self):

        try:
            if self.context:
                self.context.close()

            if self.browser:
                self.browser.close()

        finally:
            self.context = None
            self.browser = None
            self.page = None

            if self.playwright:
                self.playwright.stop()
                self.playwright = None


def run_browser():

    automation = BrowserAutomation()

    try:
        automation.start()

        automation.navigate(
            "https://example.com"
        )

        print(automation.extract_content())

        automation.take_screenshot()

    finally:
        automation.close()


if __name__ == "__main__":
    run_browser()
