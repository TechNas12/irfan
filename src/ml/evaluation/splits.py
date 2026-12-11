"""
Leave-one-out split of the ratings table for offline evaluation.

The ratings table stores no timestamps, so the held-out item is chosen at
random (seeded). Only positive ratings (>= POSITIVE_THRESHOLD, the same
threshold ALS trains on) are held out.
"""
import random
from dataclasses import dataclass, field

POSITIVE_THRESHOLD = 4.0
MIN_POSITIVES      = 3      # need >= 2 left in train after holding one out


@dataclass
class LeaveOneOutSplit:
    train_rows: list                                  # (movie_id, user_id, rating) without held-out rows
    test_users: list                                  # user ids that have a held-out item
    held_out:   dict = field(default_factory=dict)    # user_id -> movie_id
    user_train: dict = field(default_factory=dict)    # user_id -> [(movie_id, rating), ...] (test users only)


def leave_one_out(rows, seed=42, max_users=None, min_positives=MIN_POSITIVES):
    """
    rows : iterable of (movie_id, user_id, rating) on the MovieLens 0.5-5 scale.
    Holds out one random positive per eligible user. When max_users is set,
    only that many (seeded random) users are test users; everyone else keeps
    all their ratings in train, so the collaborative model still sees them.
    """
    rng = random.Random(seed)
    rows = [(int(m), int(u), float(r)) for m, u, r in rows]

    by_user = {}
    for m, u, r in rows:
        by_user.setdefault(u, []).append((m, r))

    eligible = sorted(
        u for u, items in by_user.items()
        if sum(1 for _, r in items if r >= POSITIVE_THRESHOLD) >= min_positives
    )
    if max_users is not None and len(eligible) > max_users:
        eligible = sorted(rng.sample(eligible, max_users))

    held_out = {}
    for u in eligible:
        positives = sorted(m for m, r in by_user[u] if r >= POSITIVE_THRESHOLD)
        held_out[u] = rng.choice(positives)

    train_rows = [(m, u, r) for m, u, r in rows if held_out.get(u) != m]
    user_train = {
        u: [(m, r) for m, r in by_user[u] if m != held_out[u]]
        for u in eligible
    }
    return LeaveOneOutSplit(train_rows, eligible, held_out, user_train)


def to_app_scale(rating):
    """MovieLens 0.5-5 stars -> the app's 1-10 scale."""
    return max(1.0, min(10.0, rating * 2.0))
