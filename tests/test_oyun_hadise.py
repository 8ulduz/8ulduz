"""Oyunun hadisələri: qol vuran, kart, dəqiqə (sahib 2026-12-10). Mənbə liqanın öz mənbəyidir, ayrıca sorğu yoxdur."""
import updater as u


def test_openliga_goals_side_by_score_and_kinds():
    m = {"goals": [
        {"scoreTeam1": 1, "scoreTeam2": 0, "matchMinute": 12, "goalGetterName": "Kane", "isPenalty": True},
        {"scoreTeam1": 1, "scoreTeam2": 1, "matchMinute": 50, "goalGetterName": "Musiala", "isOwnGoal": True},
        {"scoreTeam1": 2, "scoreTeam2": 1, "matchMinute": 90, "goalGetterName": "Olise"},
    ]}
    assert u.openliga_events(m) == [["12", "p", 0, "Kane"], ["50", "o", 1, "Musiala"], ["90", "g", 0, "Olise"]]
    assert u.openliga_events({}) == []


def test_parse_openliga_keeps_events_on_game():
    m = {"team1": {"teamId": 40, "teamName": "FC Bayern"}, "team2": {"teamId": 7, "teamName": "BVB"}, "matchDateTimeUTC": "2026-12-05T17:30:00Z",
         "group": {"groupName": "13. Spieltag", "groupOrderID": 13}, "matchIsFinished": True,
         "matchResults": [{"resultTypeKind": "After90Minutes", "pointsTeam1": 1, "pointsTeam2": 0}],
         "goals": [{"scoreTeam1": 1, "scoreTeam2": 0, "matchMinute": 33, "goalGetterName": "Kane"}]}
    _teams, games = u.parse_openliga([m])
    assert games[0]["ev"] == [["33", "g", 0, "Kane"]] and games[0]["played"]


def test_tsdb_detail_fields_goals_cards_and_stoppage_time():
    e = {"strHomeGoalDetails": "23':Bukayo Saka;67':Declan Rice (pen);", "strAwayYellowCards": "Vinicius 45+2'", "strAwayRedCards": "", "strHomeRedCards": None}
    assert u.tsdb_events(e) == [["23", "g", 0, "Bukayo Saka"], ["45+2", "y", 1, "Vinicius"], ["67", "p", 0, "Declan Rice"]]
    assert u.tsdb_events({}) == []


def test_events_are_bounded_and_deduplicated():
    ev = u._ev_clean([["10", "g", 0, "A"], ["10", "g", 0, "A"], ["5", "x", 0, "B"], ["7", "y", 2, "C"]] + [[str(i), "y", 1, "P"] for i in range(1, 80)])
    assert ev[0] == ["1", "y", 1, "P"] and len(ev) == u.EV_MAX and ["10", "g", 0, "A"] in ev and not any(e[1] == "x" or e[2] == 2 for e in ev)
