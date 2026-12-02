"""
Demo seed - EXPLICIT OPT-IN ONLY.

    python -m database.manage seed-demo

* Never runs automatically (not on startup, not on migration).
* Never overwrites: every row is inserted only if its primary key is absent.
* Every observation/alert/task it writes is tagged source='demo', so demo
  figures can always be told apart from real inference output
  (GET /api/system/status -> demoDataPresent).
* The numbers are fixtures for a demonstration, not measurements.
"""

from __future__ import annotations

import logging
import math
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, Type

from sqlalchemy import select
from sqlalchemy.orm import Session
from zoneinfo import ZoneInfo

from core.config import Settings, get_settings
from database import manage
from database.base import SOURCE_DEMO
from database import retailos_layout as layout
from database.connection import Database
from database.models import (
    Alert, Attendance, Camera, CameraStatus, CameraZoneMapping, CheckoutCounter, CustomerAssistanceRequest,
    DwellTimeAggregate, Employee, FootfallAggregate, Insight, Offer, Planogram, Product, QueueForecast,
    QueueObservation, QueueRules, Shelf, ShelfObservation, ShelfProduct, Shift, Store, StoreZone, Task,
    TaskHistory, ZoneOccupancy,
)

log = logging.getLogger("retailedge.seed")

STORE_ID = "store-blr-104"
SECOND_STORE_ID = "store-kor-102"

EMPLOYEES = [
    ("STF-01", "Ramesh Kumar", "inventory_associate", "Senior Inventory Associate", "Inventory & Stockroom", "available", ["Stock Management", "Forklift"]),
    ("STF-02", "Pooja Nair", "floor_runner", "Floor Runner (Dairy & Fresh)", "Floor Operations", "available", ["Restocking", "POS"]),
    ("STF-03", "Vikram Patel", "stockroom_clerk", "Stockroom Clerk", "Inventory & Stockroom", "busy", ["Receiving"]),
    ("STF-04", "Anita Desai", "supervisor", "Merchandising Floor Supervisor", "Management", "available", ["Planograms", "Team Lead"]),
    ("STF-05", "Siddharth Rao", "restock_specialist", "FMCG Restock Specialist", "Inventory & Stockroom", "available", ["FMCG"]),
    ("STF-06", "Sunita Patil", "cashier", "Senior Billing Cashier", "Checkout & Cashier", "busy", ["POS", "Cash Handling"]),
    ("STF-07", "Arjun Verma", "cashier", "Cashier & Customer Assistant", "Checkout & Cashier", "available", ["POS"]),
    ("STF-08", "Deepa Menon", "associate", "Fresh Produce Quality Associate", "Floor Operations", "available", ["Fresh Produce"]),
    ("STF-09", "Rajesh Pillai", "security", "Loss Prevention & CCTV Officer", "Security", "busy", ["CCTV"]),
    ("STF-10", "Meera Joshi", "customer_support", "Customer Service Representative", "Customer Support", "off_duty", ["Customer Support"]),
]


def _add(db: Session, model: Type, ident: Any, counters: Dict[str, int], **values) -> bool:
    """Insert only if the primary key is absent."""
    if db.get(model, ident) is not None:
        counters["skipped"] += 1
        return False
    db.add(model(**values))
    counters["inserted"] += 1
    return True


def _curve(hour: int) -> int:
    """Shape of a retail day: lunch bump + evening peak (a fixture, not a measurement)."""
    return int(40 + 170 * math.exp(-((hour - 12.5) ** 2) / 6) + 260 * math.exp(-((hour - 18.5) ** 2) / 4))


def seed_demo(settings: Settings | None = None) -> Dict[str, Any]:
    settings = settings or get_settings()
    manage.upgrade(settings)  # make sure the schema exists (backs up first if needed)
    database = Database(settings.database_url, settings.sqlite_busy_timeout_ms)
    stats = {"inserted": 0, "skipped": 0}
    try:
        with database.transaction() as db:
            _seed_store(db, stats, STORE_ID, "CHN-TNG-104", "RETAIL OS Store - Chennai", "T. Nagar Usman Road",
                        "1084, South Usman Road, T. Nagar, Chennai, Tamil Nadu 600017", "+91 44 2434 8900", 250, layout.MAP_WIDTH, layout.MAP_HEIGHT, True)
            _seed_store(db, stats, SECOND_STORE_ID, "CHN-ANN-102", "RETAIL OS Hypermarket - Anna Nagar", "Anna Nagar 2nd Avenue",
                        "42, 2nd Avenue, Anna Nagar, Chennai, Tamil Nadu 600040", "+91 44 2621 7700", 300, 900, 650, False)
    finally:
        database.dispose()
    log.info("demo seed finished", extra=stats)
    return stats


def _seed_store(db: Session, st: Dict[str, int], sid: str, code: str, name: str, branch: str, address: str, phone: str,
                capacity: int, map_w: int, map_h: int, full: bool) -> None:
    now = datetime.now(timezone.utc)
    _add(db, Store, sid, st, id=sid, code=code, name=name, branch=branch, address=address, city="Chennai", region="Tamil Nadu",
         phone=phone, manager_name="Arjun Mehta", square_footage=18500, max_capacity=capacity, open_time="07:00", close_time="23:00",
         operating_hours_label="07:00 AM - 11:00 PM (Daily)", timezone="Asia/Kolkata", map_width=map_w, map_height=map_h,
         is_open=True, edge_server_status="disconnected", data_mode="demo")
    db.flush()
    if not full:
        return  # the second store is a bare shell: lets store-filtering be demonstrated

    suffix = sid
    tz = ZoneInfo("Asia/Kolkata")

    shelves = layout.all_shelves()
    for z in layout.ZONES:
        codes = [sh.code for sh in shelves if sh.zone_id == z.id]
        _add(db, StoreZone, z.id, st, id=z.id, store_id=sid, name=z.name, zone_type=z.zone_type, aisle_number=z.aisle_number, x=z.x, y=z.y, width=z.width,
             height=z.height, color=z.color, capacity_limit=z.capacity_limit, shelf_codes=codes, description=z.description, category=z.name.split(" - ")[-1])
    db.flush()

    cam_ids: Dict[str, str] = {}
    for code, cname, ctype, zone, purpose in layout.CAMERAS:
        cid = f"cam-{sid}-{code}".lower()
        cam_ids[code] = cid
        _add(db, Camera, cid, st, id=cid, store_id=sid, camera_code=code, name=cname, camera_type=ctype, zone_id=zone, resolution="1920x1080",
             target_fps=25, stream_type="placeholder", ai_module=None, purpose=purpose)
        db.flush()
        if db.get(CameraStatus, cid) is None:
            # Demo cameras report 'unknown': no vision pipeline is attached, and we do not pretend otherwise.
            db.add(CameraStatus(camera_id=cid, state="unknown", message="Awaiting stream"))
        if db.get(CameraZoneMapping, (cid, zone)) is None:
            db.add(CameraZoneMapping(camera_id=cid, zone_id=zone))

    emp_ids: Dict[str, str] = {}
    for i, (eid, ename, role, label, dept, avail, skills) in enumerate(EMPLOYEES):
        emp_ids[eid] = eid
        _add(db, Employee, eid, st, id=eid, store_id=sid, name=ename, role=role, role_label=label, department=dept,
             email=f"{ename.lower().replace(' ', '.')}@retailedge.store", phone=f"+91 98450 {11200 + i}", assigned_zone="Main Sales Floor",
             availability=avail, skills=skills, joined_date=date(2025, 1, 6) + timedelta(days=i * 30), is_active=True)
    db.flush()

    for i, pr in enumerate(layout.all_products()):
        _add(db, Product, pr.id, st, id=pr.id, store_id=sid, sku=pr.sku, name=pr.name, brand=pr.brand, category=pr.category, department=pr.department,
             unit=pr.unit, price=pr.price, search_keywords=pr.keywords, stockroom_qty=20 + (i * 7) % 60, is_active=True)
    db.flush()

    for sh in shelves:
        _add(db, Shelf, sh.id, st, id=sh.id, store_id=sid, shelf_code=sh.code, department=sh.department, category=sh.category, aisle_location=sh.location,
             tier_count=sh.levels, capacity_units=sh.capacity_units, zone_id=sh.zone_id, camera_id=cam_ids.get(sh.camera_code) if sh.camera_code else None)
        db.flush()
        bay_products = (sh.product, *layout.SHARED_BAY_PRODUCTS.get(sh.code, ()))
        for position, bay_product in enumerate(bay_products, start=1):
            if db.scalars(select(ShelfProduct).where(ShelfProduct.shelf_id == sh.id).where(ShelfProduct.product_id == bay_product.id)).first() is None:
                db.add(ShelfProduct(shelf_id=sh.id, product_id=bay_product.id, expected_units=sh.capacity_units // len(bay_products), tier=1, position=position))
        _add(db, Planogram, f"plano-{sh.id}", st, id=f"plano-{sh.id}", store_id=sid, shelf_id=sh.id, version=1, last_verified_at=now - timedelta(minutes=3),
             slots=[{"slotId": layout.level_address(sh.code, level), "tier": level, "position": 1, "expectedProductId": sh.product.id, "expectedSku": sh.product.sku}
                    for level in range(1, sh.levels + 1)])
        detected = layout.FIXTURE_DETECTED.get(sh.code, sh.capacity_units - 2)
        db.add(ShelfObservation(store_id=sid, shelf_id=sh.id, product_id=sh.product.id, detected_units=detected, confidence=0.94,
                                planogram_compliance_pct=round(100 * min(detected, sh.capacity_units) / sh.capacity_units, 1), observed_at=now - timedelta(minutes=2),
                                source=SOURCE_DEMO))

    for cid, cname, ctype, status, cashier, rate, qlen, wait, qzone in layout.COUNTERS:
        _add(db, CheckoutCounter, cid, st, id=cid, store_id=sid, name=cname, counter_type=ctype, status=status, cashier_employee_id=cashier,
             camera_id=cam_ids[layout.QUEUE_CAMERA[qzone]], service_rate_per_min=rate)
        db.flush()
        if status != "open":
            continue
        for back in (20, 15, 10, 5, 1):
            db.add(QueueObservation(store_id=sid, counter_id=cid, queue_length=max(0, qlen + (back % 3) - 1), estimated_wait_seconds=max(0, wait + back * 2 - 10),
                                    avg_items_per_customer=6.5, observed_at=now - timedelta(minutes=back), source=SOURCE_DEMO))
        for horizon in (5, 10, 15, 30):
            db.add(QueueForecast(store_id=sid, counter_id=cid, horizon_minutes=horizon, predicted_length=float(qlen) + horizon / 10, confidence=0.8, generated_at=now, source=SOURCE_DEMO))
    if db.get(QueueRules, sid) is None:
        db.add(QueueRules(store_id=sid, config={"sla_warning_wait_minutes": 3.0, "sla_critical_wait_minutes": 4.5, "max_queue_length": 5}))

    sales_zones = [z for z in layout.ZONES if z.zone_type in layout.SALES_ZONE_TYPES]
    # Today's footfall, hourly, in store-local time up to the current hour.
    local_now = now.astimezone(tz)
    day_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    for hour in range(8, local_now.hour):
        bucket = (day_start + timedelta(hours=hour)).astimezone(timezone.utc)
        exists = db.scalars(select(FootfallAggregate).where(FootfallAggregate.store_id == sid).where(FootfallAggregate.bucket_start == bucket).where(FootfallAggregate.bucket_minutes == 60)).first()
        if exists is None:
            entries = _curve(hour)
            db.add(FootfallAggregate(store_id=sid, bucket_start=bucket, bucket_minutes=60, entries=entries, exits=int(entries * 0.93), source=SOURCE_DEMO))
            for zi, z in enumerate(sales_zones):
                db.add(DwellTimeAggregate(store_id=sid, zone_id=z.id, bucket_start=bucket, visitors=int(entries * (0.5 - zi * 0.03)), avg_dwell_seconds=300 + zi * 90, source=SOURCE_DEMO))
    for zi, z in enumerate(sales_zones):
        db.add(ZoneOccupancy(store_id=sid, zone_id=z.id, count=8 + zi * 3, observed_at=now - timedelta(minutes=1), source=SOURCE_DEMO))

    # Alerts / tasks / insights / offers / attendance
    alerts = [
        ("ALT-DEMO-01", "inventory", "stock_shortage", "critical", "KitKat bay R01-L-B02 is empty", "R01-L-B02 has been empty for 4+ minutes.", "Rack R01", "shf-r01-l-b02", None, "Send a runner from ST01 to restock 48 units."),
        ("ALT-DEMO-02", "queue", "queue_congestion", "warning", "POS02 wait is over the limit (Q02)", "6 waiting in Q02; wait is 5.8 min (limit 4.5).", "Checkout", None, "cnt-02", "Open POS04 or redirect shoppers to POS01 (express)."),
        ("ALT-DEMO-03", "inventory", "stock_shortage", "warning", "Sunflower Oil 1L running low", "R03-R-B01: 6 of 48 units left.", "Rack R03", "shf-r03-r-b01", None, "Restock 2 cases before the evening rush."),
    ]
    for aid, module, cat, sev, title, desc, zone, shelf, counter, action in alerts:
        _add(db, Alert, aid, st, id=aid, store_id=sid, module=module, category=cat, severity=sev, title=title, description=desc, zone=zone,
             shelf_id=shelf, counter_id=counter, recommended_action=action, status="active", created_at=now - timedelta(minutes=5 + len(aid)), source=SOURCE_DEMO)
    db.flush()

    tasks = [
        ("TSK-DEMO-01", "Restock KitKat 4 Finger at R01-L-B02", "shelf_replenishment", "critical", "in_progress", "STF-01", "shf-r01-l-b02", "prod-002", 48, "ALT-DEMO-01"),
        ("TSK-DEMO-02", "Replenish Sunflower Oil 1L at R03-R-B01", "shelf_replenishment", "high", "assigned", "STF-02", "shf-r03-r-b01", "prod-021", 42, "ALT-DEMO-03"),
        ("TSK-DEMO-03", "Restock Maggi Noodles at R02-R-B01", "shelf_replenishment", "medium", "new", None, "shf-r02-r-b01", "prod-013", 34, None),
    ]
    for tid, title, cat, prio, status, emp, shelf, prod, qty, alert in tasks:
        if _add(db, Task, tid, st, id=tid, store_id=sid, title=title, category=cat, priority=prio, status=status, assigned_employee_id=emp, shelf_id=shelf,
                product_id=prod, quantity=qty, alert_id=alert, due_at=now + timedelta(minutes=30), source=SOURCE_DEMO):
            db.flush()
            db.add(TaskHistory(task_id=tid, from_status=None, to_status=status, note="Demo seed"))

    today = local_now.date()
    for eid, ename, *_rest in EMPLOYEES[:9]:
        sid_shift = db.scalars(select(Shift).where(Shift.employee_id == eid).where(Shift.shift_date == today)).first()
        if sid_shift is None:
            db.add(Shift(store_id=sid, employee_id=eid, shift_date=today, shift_name="Morning Shift", start_time="08:00", end_time="16:00", break_time="12:00 - 12:45", zone="Main Sales Floor", status="confirmed"))
        att_id = f"att-demo-{eid}"
        _add(db, Attendance, att_id, st, id=att_id, store_id=sid, employee_id=eid, work_date=today, shift_name="Morning Shift", scheduled_in="08:00", scheduled_out="16:00",
             actual_in=now - timedelta(hours=3), status="present", hours_worked=3.0)

    _add(db, Insight, "INS-DEMO-01", st, id="INS-DEMO-01", store_id=sid, code="INS-QCK-101", category="queue_intelligence", severity="critical", status="pending",
         title="POS02 queue (Q02) is over the limit", zone="Billing Hall", summary="Wait is 5.8 min (limit 4.5).",
         recommended_action="Open POS04 or send a POS-certified associate to POS02.",
         evidence={"metricsTable": [{"metric": "Queue length", "measuredValue": "6 shoppers", "targetThreshold": "<= 4"}]}, source=SOURCE_DEMO)
    for oid, title, label, pid, orig, price, until, coupon in (
        ("off-01", "Fresh Morning Bakery Delight", "20% OFF COMBO", "prod-045", 180, 144, date.today() + timedelta(days=6), "BAKE20"),
        ("off-02", "Fresh Curd Saver", "BUY 2 SAVE 15%", "prod-034", 45, 38, date.today() + timedelta(days=11), "CURD15"),
    ):
        buy_n = int(label.split()[1]) if label.upper().startswith("BUY ") and label.split()[1].isdigit() else 1
        _add(db, Offer, oid, st, id=oid, store_id=sid, title=title, discount_label=label, product_id=pid, original_price=orig, offer_price=price, valid_until=until, coupon_code=coupon,
             is_active=True, min_quantity=buy_n, conditions=f"Applies when you buy {buy_n} or more." if buy_n > 1 else None)
    _add(db, CustomerAssistanceRequest, "REQ-DEMO-01", st, id="REQ-DEMO-01", store_id=sid, category="cannot_find_product", description="Looking for Sourdough in the bakery",
         aisle_or_zone="B01 Bakery & Hot Food", product_id="prod-045", product_name="Artisan Country Sourdough Loaf", status="assigned", assigned_employee_id="STF-01")


def seed_footfall_history(settings: Settings | None = None, days: int = 7) -> Dict[str, Any]:
    """DEMO fixture: hourly footfall for the PREVIOUS `days` days of the full demo store (never today, so today's totals stay camera-only).

    It gives the charts a baseline and the forecast something to work from. Rows are tagged source 'demo'; existing buckets are skipped (idempotent).
    Weekday factors and the small deterministic noise are invented - this is not a measurement."""
    import random

    settings = settings or get_settings()
    manage.upgrade(settings)
    database = Database(settings.database_url, settings.sqlite_busy_timeout_ms)
    inserted = 0
    try:
        with database.transaction() as db:
            store = db.get(Store, STORE_ID)
            if store is None:
                return {"inserted": 0, "note": "demo store not found; run seed-demo first"}
            tz = ZoneInfo(store.timezone or "Asia/Kolkata")
            today = datetime.now(timezone.utc).astimezone(tz).date()
            weekday_factor = [0.92, 0.95, 0.97, 1.0, 1.12, 1.3, 1.22]  # Mon..Sun
            for back in range(1, days + 1):
                day = today - timedelta(days=back)
                rnd = random.Random(f"{STORE_ID}-{day.isoformat()}")
                for hour in range(8, 23):
                    bucket = datetime(day.year, day.month, day.day, hour, tzinfo=tz).astimezone(timezone.utc)
                    exists = db.scalars(select(FootfallAggregate).where(FootfallAggregate.store_id == STORE_ID).where(FootfallAggregate.bucket_start == bucket)
                                        .where(FootfallAggregate.bucket_minutes == 60)).first()
                    if exists is not None:
                        continue
                    entries = max(0, int(_curve(hour) * weekday_factor[day.weekday()] * rnd.uniform(0.9, 1.1)))
                    db.add(FootfallAggregate(store_id=STORE_ID, bucket_start=bucket, bucket_minutes=60, entries=entries, exits=int(entries * 0.93), source=SOURCE_DEMO))
                    inserted += 1
    finally:
        database.dispose()
    return {"inserted": inserted, "days": days}
