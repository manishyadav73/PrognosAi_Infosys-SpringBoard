"""Browser regression check. Run against a local server with built model assets."""
import os

from playwright.sync_api import expect, sync_playwright


def check_upload(page):
    page.goto("http://127.0.0.1:8000/#upload")
    sample = page.get_by_role("button", name="Download example CSV")
    with page.expect_download() as download:
        sample.click()
    csv = download.value.path().read_bytes()
    expected = page.locator("#rul").inner_text() + " cycles"
    result = page.get_by_role("status").filter(has_text="Estimated remaining life")
    file_input = page.locator("#file")
    file_input.set_input_files({"name": "example.csv", "mimeType": "text/csv", "buffer": csv})
    expect(result).to_contain_text(expected)

    requests = []
    def unavailable(route):
        requests.append(route.request)
        route.fulfill(status=503, json={"detail": "Model unavailable"})

    page.route("**/api/predict", unavailable)
    page.locator("#drop").evaluate(
        """(zone, csv) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([csv], 'dropped.csv', {type: 'text/csv'}));
          zone.dispatchEvent(new DragEvent('drop', {dataTransfer: transfer, bubbles: true}));
        }""", "\ufeff" + csv.decode()
    )
    retry = page.get_by_role("button", name="Retry prediction")
    expect(retry).to_be_visible()
    assert len(requests) == 1
    page.unroute("**/api/predict", unavailable)
    retry.click()
    expect(result).to_contain_text(expected)
    expect(result).to_contain_text("dropped.csv")
    expect(retry).to_be_hidden()

    bad_csv = b"oops," + csv.split(b",", 1)[1]
    file_input.set_input_files({"name": "bad.csv", "mimeType": "text/csv", "buffer": bad_csv})
    expect(page.locator("#prediction")).to_contain_text("Row 1, column 1")
    expect(retry).to_be_hidden()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        check_upload(browser.new_page(service_workers="block"))
        browser.close()
        print("CSV selection, drop, retry and validation passed.")
