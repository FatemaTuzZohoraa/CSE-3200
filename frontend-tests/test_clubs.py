"""Club directory visibility + club details page tests."""

from selenium.webdriver.common.by import By

from helpers import api_request, exists, goto, wait_testid, wait_text


def test_directory_shows_approved_clubs_and_hides_pending(driver, make_club):
    approved = make_club(status="approved")
    pending = make_club(status="pending")

    goto(driver, "/clubs")

    # The approved club must render as a card...
    wait_testid(driver, f"club-card-{approved['id']}")
    wait_text(driver, approved["name"])
    assert exists(driver, f"club-card-{approved['id']}")

    # ...and the pending one must never be fetched/shown by the public listing.
    assert not exists(driver, f"club-card-{pending['id']}"), "pending club card should be hidden"
    assert pending["name"] not in driver.page_source, "pending club should not appear in the directory"


def test_club_details_page_opens(driver, make_club):
    club = make_club(status="approved")

    goto(driver, f"/clubs/{club['id']}")

    wait_testid(driver, "club-details-page")
    name_heading = wait_testid(driver, "club-details-name")

    assert club["name"] in name_heading.text


def test_directory_orders_clubs_by_verified_achievements(
    driver, make_club, make_achievement, make_student
):
    """Clubs with more verified achievements rank higher on the directory."""
    author = make_student()

    more = make_club(status="approved")
    fewer = make_club(status="approved")

    # `more` has two verified achievements.
    make_achievement(more["id"], created_by=author["id"], status="verified")
    make_achievement(more["id"], created_by=author["id"], status="verified")

    # `fewer` has none verified. Three pending rows make the test fail loudly if
    # pending achievements ever leak into the count, because that would push
    # `fewer` ahead of `more`.
    for _ in range(3):
        make_achievement(fewer["id"], created_by=author["id"], status="pending")

    # 1) The API ranks by verified achievements and returns the count.
    status, body = api_request("GET", "/api/clubs")
    assert status == 200, body

    clubs = body["clubs"]
    ids = [str(club["id"]) for club in clubs]
    assert ids.index(str(more["id"])) < ids.index(str(fewer["id"])), \
        "club with verified achievements should come first"

    by_id = {str(club["id"]): club for club in clubs}
    assert by_id[str(more["id"])]["achievements_count"] == 2
    assert by_id[str(fewer["id"])]["achievements_count"] == 0, \
        "pending achievements must not count"

    # 2) The Clubs page keeps the backend order.
    goto(driver, "/clubs")
    wait_testid(driver, f"club-card-{more['id']}")
    wait_testid(driver, f"club-card-{fewer['id']}")

    card_ids = [
        card.get_attribute("data-testid").replace("club-card-", "", 1)
        for card in driver.find_elements(By.CSS_SELECTOR, '[data-testid^="club-card-"]')
    ]
    assert card_ids.index(str(more["id"])) < card_ids.index(str(fewer["id"])), \
        "the Clubs page should show the backend order"
