"""Every Westgard rule must react to its own pattern and to nothing else."""
import pytest

from src.qc.rules import evaluate_series


@pytest.mark.parametrize("values,status,rules", [
    ([0.1, -0.5, 0.3, 1.2, -0.8], "PASS", []),
    ([0.2, 2.1, -0.1], "WARNING", ["1-2s"]),                      # one value beyond 2 SD
    ([0.1, -0.2, 3.5], "FAIL", ["1-2s", "1-3s"]),                 # one value beyond 3 SD
    ([0.1, -2.5, -2.8, 0.2], "FAIL", ["1-2s", "2-2s"]),           # two in a row beyond 2 SD
    ([1.1, 1.2, 1.3, 1.4], "FAIL", ["4-1s"]),                     # four in a row beyond 1 SD
    ([0.4, 0.2, 0.5, 0.1, 0.6, 0.3, 0.2, 0.4, 0.1, 0.5], "FAIL", ["10x"]),  # ten in a row on one side
])
def test_each_rule_finds_its_pattern(values, status, rules):
    assert evaluate_series(values) == {"status": status, "rules": rules}


def test_r4s_compares_the_controls_of_one_run():
    high = [0.1, 0.2, 2.3]
    assert evaluate_series(high, [(0, 1), (0, 1), (-2.2, 2.3)]) == {"status": "FAIL", "rules": ["1-2s", "R-4s"]}
    assert evaluate_series(high, [(0, 1), (0, 1), (-1.9, 2.3)]) == {"status": "WARNING", "rules": ["1-2s"]}
    # high in one run and low in the next one is not R-4s, the rule only counts inside a run
    assert evaluate_series([0.1, 2.3, -2.2], [(0, 1), (0, 2.3), (-2.2, 0)]) == {"status": "WARNING", "rules": ["1-2s"]}


def test_values_exactly_on_the_limit_are_allowed():
    assert evaluate_series([2.0, -2.0])["status"] == "PASS"
    assert evaluate_series([1.0, 1.0, 1.0, 1.0])["status"] == "PASS"


def test_an_old_problem_does_not_count_forever():
    assert evaluate_series([3.5, 0.1, -0.2, 0.1])["status"] == "PASS"
