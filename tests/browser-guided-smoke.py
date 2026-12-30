"""Browser check with a mock Document Picture-in-Picture window (normal visible popup)."""
from playwright.sync_api import sync_playwright
import os
base=os.getenv("TEST_URL","http://127.0.0.1:3111/")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME_BIN","/usr/bin/chromium"),headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
    ctx=browser.new_context()
    ctx.route("https://**/*",lambda r:r.abort())
    ctx.add_init_script("""Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:{requestWindow:async()=>window.open('about:blank','_blank','width=460,height=620')}});""")
    page=ctx.new_page()
    calls=[]
    page.route("**/api/assessment",lambda r:(calls.append(r.request.post_data_json),r.fulfill(json={"answer":"Mock authorized explanation"})))
    page.goto(base)
    page.locator("#app-password").fill("test-only-password")
    page.get_by_role("button",name="Sign in").click()
    page.get_by_role("button",name="Assessment studio").click()
    page.get_by_role("button",name="Guided study",exact=True).click()
    page.get_by_role("button",name="Start study deck").click()
    page.get_by_text("CARD 1 / 20",exact=True).wait_for()
    assert page.locator(".guided-answer").inner_text().strip()
    with page.expect_popup() as pop: page.get_by_role("button",name="Open floating study").click()
    floating=pop.value
    floating.get_by_text("CARD 1 / 20",exact=True).wait_for()
    floating.get_by_role("button",name="Next card").click()
    page.get_by_text("CARD 2 / 20",exact=True).wait_for()
    floating.get_by_text("CARD 2 / 20",exact=True).wait_for()
    assert len(calls)==0
    floating.get_by_role("button",name="Close study window").click()
    page.get_by_role("button",name="Authorized reference").click()
    page.get_by_label("I have permission",exact=False).check()
    with page.expect_popup() as pop: page.get_by_role("button",name="Open floating reference").click()
    floating=pop.value
    floating.get_by_label("Review or paste one question").fill("How does HashMap work?")
    assert floating.get_by_role("button",name="Read shared frame").is_disabled()
    floating.get_by_role("button",name="Search local bank").click()
    floating.get_by_text("How does HashMap work · Exact wording").wait_for()
    assert len(calls)==0
    floating.get_by_role("button",name="Request AI explanation").click()
    floating.get_by_text("Mock authorized explanation").wait_for()
    assert len(calls)==1
    floating.get_by_label("Review or paste one question").fill("What is a queue?")
    assert floating.get_by_role("button",name="Request AI explanation").is_disabled()
    assert floating.get_by_text("Mock authorized explanation").count()==0
    print("PASS: local guided study and synchronized manually reviewed floating reference; cloud request explicitly triggered.")
    browser.close()
