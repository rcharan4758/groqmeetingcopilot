"""Run with APP_PASSWORD=test-only-password, app on port 3102, CHROME_BIN=/tmp/chromium."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    chrome=os.getenv("CHROME_BIN")
    args=["--no-sandbox","--disable-dev-shm-usage"]
    if chrome=="/tmp/chromium":args+=["--single-process","--no-zygote"]
    browser=p.chromium.launch(executable_path=chrome,headless=True,args=args)
    ctx=browser.new_context()
    ctx.route("https://**/*",lambda r:r.abort())
    base=os.getenv("TEST_URL","http://127.0.0.1:3102/")
    assert ctx.request.post(base+"api/career",data={"question":"q","answer":"a"}).status==401
    page=ctx.new_page()
    calls=[]
    def coach(route):
        calls.append(route.request.post_data_json)
        route.fulfill(json={"feedback":"Mock coach: state your verified outcome."})
    page.route("**/api/career",coach)
    page.goto(base)
    assert "Gartner" not in page.locator("body").inner_text()
    page.locator("#app-password").fill("test-only-password")
    page.get_by_role("button",name="Sign in").click()
    page.get_by_role("button",name="Career studio",exact=True).click()
    page.get_by_role("heading",name="Career studio").wait_for()
    page.locator("#job-description").fill("Senior Java and Spring Boot role. Kafka and Terraform experience required.")
    page.get_by_role("heading",name="Skills found in your profile",exact=False).wait_for()
    assert "Java" in page.locator(".career-chips").first.inner_text()
    assert "Terraform" in page.locator(".career-chips.gaps").inner_text()
    page.get_by_role("button",name="Practice these questions").click()
    page.locator("#practice-answer").fill("I design Java services and test error handling. I would validate the design against operational constraints.")
    assert page.get_by_text("Reference answer — compare, do not memorize").count()==0
    page.get_by_role("button",name="Submit answer").click()
    page.get_by_text("Local practice feedback").wait_for()
    assert len(calls)==0
    page.get_by_role("button",name="Request AI feedback (optional)").click()
    page.locator(".career-coach").get_by_text("Mock coach: state your verified outcome.").wait_for()
    assert len(calls)==1
    page.get_by_role("button",name="STAR stories",exact=True).click()
    page.get_by_label("Title").fill("Verified modernization story")
    page.get_by_label("I verified the story and its results.").check()
    page.get_by_role("button",name="Save story").click()
    page.reload()
    page.get_by_role("button",name="Career studio",exact=True).click()
    page.get_by_role("button",name="STAR stories",exact=True).click()
    assert page.get_by_label("Title").input_value()=="Verified modernization story"
    assert page.get_by_label("I verified the story and its results.").is_checked()
    page.get_by_role("button",name="Mock interview",exact=True).click()
    assert page.locator(".career-attempt").count()==1
    page.get_by_role("button",name="Back to copilot").click()
    page.get_by_text("Interview knowledge bank",exact=True).wait_for()
    page.get_by_role("button",name="Sign out",exact=True).click()
    page.get_by_role("button",name="Sign in").wait_for()
    assert "Gartner" not in page.locator("body").inner_text()
    print("PASS: auth, JD matching, no-cloud local mock, mocked AI feedback, STAR persistence, history, back to copilot and sign-out.")
    browser.close()
