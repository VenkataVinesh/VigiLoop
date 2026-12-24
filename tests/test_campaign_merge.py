"""Synthetic reports: two campaigns and a later report that links both."""
import pytest

from backend import campaigns, store


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    monkeypatch.setenv("VIGILOOP_DB", str(tmp_path / "test.db"))


def add(indicators, word):
    with store.connect() as db:
        return campaigns.add_report(db, indicators, [word], [])


def campaign(domain):
    return [add([f"domain:{domain}"], f"{domain}-{n}") for n in range(3)][-1][2]


def decide(campaign_id, decision):
    with store.connect() as db:
        campaigns.decide(db, campaign_id, decision, "test")


def state():
    with store.connect() as db:
        listed = {c["id"]: c for c in campaigns.list_campaigns(db)}
        assigned = [r["campaign_id"] for r in db.execute("SELECT campaign_id FROM reports ORDER BY rowid")]
    return listed, assigned


def bridge():
    return add(["domain:a.example", "domain:b.example"], "bridge")


def test_bridging_report_merges_undecided_campaigns():
    first, second = campaign("a.example"), campaign("b.example")
    assert first != second

    merged = bridge()[2]

    listed, assigned = state()
    assert merged == first and list(listed) == [first]
    assert assigned == [first] * 7 and listed[first]["report_count"] == 7
    assert {"Shared domain a.example", "Shared domain b.example",
            f"Includes merged campaign {second}"} <= set(listed[first]["reasons"])


def test_merge_drops_the_rehearsal_of_the_removed_campaign():
    first, second = campaign("a.example"), campaign("b.example")
    with store.connect() as db:
        for campaign_id in (first, second):
            campaigns.save_rehearsal(db, campaign_id, {"at_risk": 2, "still_at_risk": 1, "answered": 4})

    bridge()

    with store.connect() as db:
        assert [r["campaign_id"] for r in db.execute("SELECT campaign_id FROM rehearsals")] == [first]


def test_bridge_joins_the_undecided_campaign_even_if_it_matches_the_decided_one_more():
    decided = campaign("a.example")
    add(["domain:b.example"], "one")
    add(["domain:b.example"], "two")
    open_id = add(["domain:b.example", "domain:c.example"], "three")[2]
    decide(decided, "approve")

    # Matches all three decided reports and one of the three undecided ones.
    assert add(["domain:a.example", "domain:c.example"], "bridge")[2] == open_id
    assert state()[0][decided]["report_count"] == 3


@pytest.mark.parametrize("decision,status", [("approve", "approved"), ("reject", "rejected"), ("hold", "held")])
@pytest.mark.parametrize("decided", ["a.example", "b.example"])
def test_decided_campaign_stays_separate_and_the_link_is_flagged(decided, decision, status):
    ids = {d: campaign(d) for d in ("a.example", "b.example")}
    kept = ids.pop(decided)
    (open_id,) = ids.values()
    decide(kept, decision)
    before = state()[0][kept]

    assert bridge()[2] == open_id

    listed, assigned = state()
    assert listed[kept] == before and listed[kept]["status"] == status
    assert listed[open_id]["status"] == "candidate" and listed[open_id]["report_count"] == 4
    assert assigned.count(kept) == 3
    assert f"Also linked to campaign {kept}, kept separate because it was already {status}" in listed[open_id]["reasons"]


def test_two_decided_campaigns_are_not_merged():
    first, second = campaign("a.example"), campaign("b.example")
    decide(first, "approve")
    decide(second, "reject")

    joined = bridge()[2]

    listed, assigned = state()
    other = second if joined == first else first
    assert sorted(c["report_count"] for c in listed.values()) == [3, 4]
    assert listed[first]["status"] == "approved" and listed[second]["status"] == "rejected"
    assert any(other in r for r in listed[joined]["reasons"])
    assert add(["domain:b.example"], "later")[2] == second


def test_later_report_stays_with_the_decided_campaign_it_matches():
    first, second = campaign("a.example"), campaign("b.example")
    decide(first, "approve")
    bridge()

    assert add(["domain:a.example"], "later")[2] == first
    assert state()[0][second]["report_count"] == 4


@pytest.mark.parametrize("indicators", [["domain:d.example"], ["domain:a.example", "domain:d.example"]])
def test_earlier_bridges_to_a_decided_campaign_do_not_merge_candidates(indicators):
    first, second, decided = campaign("a.example"), campaign("b.example"), campaign("d.example")
    decide(decided, "approve")
    add(["domain:a.example", "domain:d.example"], "earlier-a")
    add(["domain:b.example", "domain:d.example"], "earlier-b")
    assert set(state()[0]) == {first, second, decided}

    add(indicators, "new")

    listed = state()[0]
    assert set(listed) == {first, second, decided}
    assert f"Also linked to campaign {second}, not merged because the link runs through a decided campaign" \
        in listed[first]["reasons"]


def test_direct_link_still_merges_candidates_next_to_a_decided_campaign():
    first, second, decided = campaign("a.example"), campaign("b.example"), campaign("d.example")
    decide(decided, "approve")

    joined = add(["domain:a.example", "domain:b.example", "domain:d.example"], "bridge")[2]

    listed = state()[0]
    assert joined == first and set(listed) == {first, decided}
    assert listed[first]["report_count"] == 7 and listed[decided]["report_count"] == 3