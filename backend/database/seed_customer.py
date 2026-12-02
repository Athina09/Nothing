"""
Customer PWA seeds - EXPLICIT OPT-IN ONLY.

    python -m database.manage seed-demo-catalog [--store store-blr-104]   # demo stores only
    python -m database.manage seed-store-map --store <id> [--replace]     # prototype floor plan graph from the store's zones

* seed-demo-catalog refuses any store whose data_mode is not 'demo' - real stores never receive fixture products, prices or offers.
  It only inserts rows whose primary key is absent and only fills product fields that are still empty.
* Every shelf observation it writes is tagged source='demo'.
* seed-store-map persists ONE versioned layout (labelled "prototype"); routes re-use it, nothing is regenerated per request.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.config import Settings, get_settings
from core.errors import InvalidStateError
from database import manage, retailos_layout
from database.base import SOURCE_DEMO
from database.connection import Database
from database.models import Offer, Store
from services.common import store_tz

log = logging.getLogger("retailedge.seed")

DEFAULT_STORE = "store-blr-104"

# id, title, label, type, value, product, category, offer_price, original, days_from, days_until, min_qty, stackable, conditions, coupon
OFFERS = [
    ("off-c01", "Dairy Week: Amul Taaza", "NOW ₹52", "fixed_price", None, "prod-033", None, 52, 56, 0, 7, 1, False, None, None),
    ("off-c02", "10% off Chocolate & Packaged Snacks", "10% OFF", "percent", 10, None, "Chocolate & Packaged Snacks", None, None, 0, 5, 1, True, "Applies to every product in Chocolate & Packaged Snacks (rack R01).", None),
    ("off-c03", "₹5 off Lay's Classic", "₹5 OFF", "amount", 5, "prod-005", None, None, 20, 0, 5, 1, True, "Can be combined with the Chocolate & Packaged Snacks discount.", None),
    ("off-c04", "Buy 3 Maggi, save 15%", "BUY 3 SAVE 15%", "percent", 15, "prod-013", None, None, 56, 0, 10, 3, False, "Applies when you buy 3 or more packs.", "MAGGI3"),
    ("off-c05", "Nescafe Classic offer", "NOW ₹299", "fixed_price", None, "prod-026", None, 299, 330, 0, 14, 1, False, None, None),
    ("off-c06", "Weekend Juice Fest", "20% OFF", "percent", 20, "prod-029", None, None, 125, -9, -1, 1, False, None, None),   # expired - never shown
    ("off-c07", "Rice Festival", "₹50 OFF", "amount", 50, "prod-017", None, None, 699, 3, 10, 1, False, None, None),          # scheduled - not active yet
]


def _store(db: Session, store_id: str) -> Store:
    store = db.get(Store, store_id)
    if store is None:
        raise InvalidStateError(f"Store '{store_id}' does not exist (run seed-demo first for the demo stores)")
    return store


def seed_catalog_into(db: Session, store_id: str = DEFAULT_STORE) -> Dict[str, Any]:
    store = _store(db, store_id)
    if store.data_mode != "demo":
        raise InvalidStateError(f"Store '{store_id}' is in REAL mode - demo products, prices and offers are never added to a real store")
    # Products, shelves (R01-L-B02 ...) and planogram mappings come from the RETAIL OS layout in `seed-demo`; this adds the shopper offers only.
    stats = {"offersInserted": 0}
    now = datetime.now(timezone.utc)
    today = now.astimezone(store_tz(store)).date()

    for (oid, title, label, dtype, value, pid, cat, offer_price, orig, d_from, d_until, min_q, stack, cond, coupon) in OFFERS:
        if db.get(Offer, oid) is None:
            db.add(Offer(id=oid, store_id=store_id, title=title, discount_label=label, discount_type=dtype, discount_value=value, product_id=pid, category=cat,
                         offer_price=offer_price, original_price=orig, valid_from=today + timedelta(days=d_from), valid_until=today + timedelta(days=d_until),
                         min_quantity=min_q, stackable=stack, conditions=cond, coupon_code=coupon, is_active=True))
            stats["offersInserted"] += 1
    db.flush()
    return stats


def seed_demo_catalog(settings: Optional[Settings] = None, store_id: str = DEFAULT_STORE) -> Dict[str, Any]:
    settings = settings or get_settings()
    manage.upgrade(settings)
    database = Database(settings.database_url, settings.sqlite_busy_timeout_ms)
    try:
        with database.transaction() as db:
            stats = seed_catalog_into(db, store_id)
    finally:
        database.dispose()
    log.info("demo catalogue seed finished", extra=stats)
    return stats


def seed_store_map(settings: Optional[Settings] = None, store_id: str = DEFAULT_STORE, replace: bool = False) -> Dict[str, Any]:
    from services.store_map import build_prototype_layout, load_graph, validate

    settings = settings or get_settings()
    manage.upgrade(settings)
    database = Database(settings.database_url, settings.sqlite_busy_timeout_ms)
    try:
        with database.transaction() as db:
            _store(db, store_id)
            stats = build_prototype_layout(db, store_id, replace=replace, extra_paths=retailos_layout.WALKWAYS)
            stats["validation"] = validate(load_graph(db, store_id))
    finally:
        database.dispose()
    log.info("store map seed finished", extra={k: v for k, v in stats.items() if k != "validation"})
    return stats
