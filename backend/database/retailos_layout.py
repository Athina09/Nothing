"""
RETAIL OS - Inventory + Queue Management Layout (project design, revision 02).

Single source of truth for the demo store's physical layout. It is the store's rack geometry, shelf addresses, stockroom, four tills, queue lanes and camera points.

Shelf address:  <rack>-<face>-<bay>-<level>   e.g.  R01-L-B02-S03
    rack  R01..R04   face L/R (looking toward the rear)   bay B01..B04   level S01..S04 (counted from the bottom)
Department shelves (D01, P01.., M01.., B01, L01, F01) are addressed <dept>[-<bay>]-<level> (D01-B02-S03, P01-S01).

Everything is plain immutable data; database/seed*.py read it, nothing here touches the database.
"""

from __future__ import annotations

from typing import Dict, List, NamedTuple, Optional, Tuple

MAP_WIDTH = 1090
MAP_HEIGHT = 900
LEVELS = 4  # S01..S04 per bay
UNITS_PER_LEVEL = 12


class Zone(NamedTuple):
    id: str
    name: str  # "<code> - <label>"; the part after " - " is the zone category
    zone_type: str  # aisle | department | stockroom | help_desk | trolley | checkout | entrance | exit
    aisle_number: Optional[int]
    x: int
    y: int
    width: int
    height: int
    color: str
    capacity_limit: int
    description: str


# Racks are `aisle` zones (110 wide, centred on the 62-wide rack) so the walkway builder puts a lane between neighbours.
RACK_X = {"R01": 347, "R02": 458, "R03": 569, "R04": 680}
RACK_LABEL = {
    "R01": "Chocolate & Snacks",
    "R02": "Biscuits & Instant Food",
    "R03": "Grocery Staples",
    "R04": "Beverages",
}
RACK_COLOR = {"R01": "#8B5CF6", "R02": "#EC4899", "R03": "#F59E0B", "R04": "#06B6D4"}

ZONES: Tuple[Zone, ...] = (
    Zone("zone-entrance", "C01 - Entrance", "entrance", None, 70, 862, 150, 32, "#10B981", 40, "Main entrance"),
    Zone("zone-exit", "Exit", "exit", None, 940, 862, 150, 32, "#64748B", 40, "Exit / post-billing exit route"),
    Zone("zone-cs01", "CS01 - Customer Service", "help_desk", None, 26, 576, 225, 85, "#3B82F6", 20, "Returns / assistance, separate from billing queues"),
    Zone("zone-tr01", "TR01 - Trolley Bay", "trolley", None, 26, 699, 225, 80, "#94A3B8", 20, "Trolleys parked outside the customer route"),
    Zone("zone-st01", "ST01 - Stockroom", "stockroom", None, 26, 32, 215, 85, "#F59E0B", 6, "Receiving / reserve stock, staff access only"),
    Zone("zone-m01", "M01 - Meat & Poultry", "department", None, 273, 32, 232, 85, "#F43F5E", 15, "Service display"),
    Zone("zone-m02", "M02 - Seafood", "department", None, 537, 32, 208, 85, "#38BDF8", 15, "Ice display"),
    Zone("zone-b01", "B01 - Bakery & Hot Food", "department", None, 777, 32, 283, 85, "#FB923C", 20, "Puffs, buns, takeaway"),
    Zone("zone-d01", "D01 - Dairy", "department", None, 26, 183, 78, 278, "#0EA5E9", 12, "Dairy cabinet bank (5 doors)"),
    Zone("zone-p01", "P01 - Fruit", "department", None, 124, 186, 166, 75, "#EF4444", 15, "Produce"),
    Zone("zone-p02", "P02 - Vegetables", "department", None, 124, 306, 166, 75, "#22C55E", 15, "Produce"),
    Zone("zone-p03", "P03 - Potted Plants", "department", None, 124, 414, 166, 38, "#84CC16", 8, "Plants"),
    Zone("zone-l01", "L01 - Deli & Pickles", "department", None, 844, 189, 213, 110, "#A78BFA", 12, "Deli and pickles"),
    Zone("zone-f01", "F01 - Chilled Display", "department", None, 844, 339, 213, 113, "#7DD3FC", 12, "Chilled cabinet grouping, linked to cold-stock alerts"),
    *(
        Zone(f"zone-{rk.lower()}", f"{rk} - {RACK_LABEL[rk]}", "aisle", i + 1, RACK_X[rk], 163, 110, 298, RACK_COLOR[rk], 25,
             f"Rack {rk}: 4 bays x {LEVELS} levels, faces L/R")
        for i, rk in enumerate(("R01", "R02", "R03", "R04"))
    ),
    *(
        Zone(f"zone-q0{i}", f"Q0{i} - Queue ROI", "checkout", None, x, 584, 120, 147, "#A855F7", 6,
             f"Waiting-area polygon for POS0{i}; excludes cashier and shopping aisles")
        for i, x in ((1, 451), (2, 605), (3, 758), (4, 912))
    ),
)
SALES_ZONE_TYPES = ("aisle", "department")  # zones that carry shopper dwell / occupancy

# (code, name, camera_type, zone, purpose) - positions are candidate points; coverage must be tested on site
CAMERAS: Tuple[Tuple[str, str, str, str, str], ...] = (
    ("C01", "C01 - Entrance traffic", "entrance", "zone-entrance", "Entrance traffic and footfall line"),
    ("C02", "C02 - Aisle occupancy overview", "aisle", "zone-r02", "Occupancy across racks R01-R04 and the main cross-aisle"),
    ("C03", "C03 - Queues Q01-Q02", "checkout", "zone-q01", "Queue ROI Q01-Q02"),
    ("C04", "C04 - Queues Q03-Q04", "checkout", "zone-q03", "Queue ROI Q03-Q04"),
    ("SV01", "SV01 - Shelf view R01-R02", "shelf", "zone-r01", "Dedicated shelf-stock view"),
    ("SV02", "SV02 - Shelf view R03-R04", "shelf", "zone-r03", "Dedicated shelf-stock view"),
)
SHELF_CAMERA = {"R01": "SV01", "R02": "SV01", "R03": "SV02", "R04": "SV02"}
QUEUE_CAMERA = {"zone-q01": "C03", "zone-q02": "C03", "zone-q03": "C04", "zone-q04": "C04"}

# POS counter id, name, type, status, cashier employee, service rate/min, fixture queue length, fixture wait seconds, queue zone
COUNTERS: Tuple[Tuple[str, str, str, str, Optional[str], float, int, int, str], ...] = (
    ("cnt-01", "POS01", "express", "open", "STF-07", 1.35, 2, 90, "zone-q01"),
    ("cnt-02", "POS02", "standard", "open", "STF-06", 1.05, 6, 348, "zone-q02"),
    ("cnt-03", "POS03", "standard", "open", "STF-02", 1.10, 3, 168, "zone-q03"),
    ("cnt-04", "POS04", "standard", "closed", None, 1.00, 0, 0, "zone-q04"),
)


class Product(NamedTuple):
    id: str
    sku: str
    name: str
    brand: str
    category: str
    department: str
    unit: str
    price: Optional[int]  # None = the store has not set a price yet
    keywords: str


def _p(n: int, sku: str, name: str, brand: str, cat: str, dept: str, unit: str, price: Optional[int], kw: str) -> Product:
    return Product(f"prod-{n:03d}", sku, name, brand, cat, dept, unit, price, kw)


_SNK, _BIS, _GRO, _BEV = "Chocolate & Packaged Snacks", "Biscuits & Instant Food", "Grocery Staples", "Beverages"

# Four products per rack face, one per bay (B01..B04); the SKU sits on every level of its bay.
RACK_FACES: Dict[Tuple[str, str], Tuple[Product, ...]] = {
    ("R01", "L"): (
        _p(1, "SKU-CHO-1001", "Cadbury Dairy Milk Silk 60g", "Cadbury", "Chocolates", _SNK, "60g", 80, "chocolate silk"),
        _p(2, "SKU-CHO-1002", "Nestle KitKat 4 Finger 37g", "Nestle", "Chocolates", _SNK, "37g", 40, "kitkat wafer chocolate"),
        _p(3, "SKU-CHO-1003", "Amul Dark Chocolate 150g", "Amul", "Chocolates", _SNK, "150g", 175, "dark chocolate"),
        _p(4, "SKU-CHO-1004", "Cadbury 5 Star 40g", "Cadbury", "Chocolates", _SNK, "40g", 20, "caramel chocolate bar"),
    ),
    ("R01", "R"): (
        _p(5, "SKU-SNK-1101", "Lay's Classic Salted Chips 52g", "Lay's", "Chips", _SNK, "52g", 20, "chips crisps wafers"),
        _p(6, "SKU-SNK-1102", "Kurkure Masala Munch 90g", "Kurkure", "Chips", _SNK, "90g", 20, "kurkure masala snack"),
        _p(7, "SKU-SNK-1103", "Haldiram's Aloo Bhujia 400g", "Haldiram's", "Namkeen", _SNK, "400g", 110, "namkeen bhujia"),
        _p(8, "SKU-SNK-1104", "Roasted Peri-Peri Makhana 150g", "Farmley", "Healthy Snacks", _SNK, "150g", 160, "makhana fox nuts"),
    ),
    ("R02", "L"): (
        _p(9, "SKU-BIS-2001", "Parle-G Gold Biscuits 800g", "Parle", "Biscuits", _BIS, "800g", 90, "biscuits glucose"),
        _p(10, "SKU-BIS-2002", "Britannia Good Day Cashew 200g", "Britannia", "Biscuits", _BIS, "200g", 40, "cookies cashew"),
        _p(11, "SKU-BIS-2003", "Oreo Original Cream 120g", "Oreo", "Biscuits", _BIS, "120g", 35, "oreo sandwich cookies"),
        _p(12, "SKU-BIS-2004", "Sunfeast Dark Fantasy Choco Fills 300g", "Sunfeast", "Biscuits", _BIS, "300g", 120, "choco fills cookies"),
    ),
    ("R02", "R"): (
        _p(13, "SKU-INS-2101", "Maggi 2-Minute Masala Noodles 280g", "Maggi", "Instant Noodles", _BIS, "280g", 56, "noodles instant maggi"),
        _p(14, "SKU-INS-2102", "Yippee Magic Masala Noodles 240g", "Sunfeast", "Instant Noodles", _BIS, "240g", 50, "noodles yippee"),
        _p(15, "SKU-INS-2103", "Knorr Classic Tomato Soup 53g", "Knorr", "Soups", _BIS, "53g", 55, "soup tomato instant"),
        _p(16, "SKU-INS-2104", "Kellogg's Corn Flakes 475g", "Kellogg's", "Cereal", _BIS, "475g", 210, "cornflakes breakfast cereal"),
    ),
    ("R03", "L"): (
        _p(17, "SKU-GRO-3001", "India Gate Basmati Rice 5kg", "India Gate", "Rice", _GRO, "5kg", 699, "rice basmati"),
        _p(18, "SKU-GRO-3002", "Aashirvaad Whole Wheat Atta 5kg", "Aashirvaad", "Atta", _GRO, "5kg", 280, "atta wheat flour"),
        _p(19, "SKU-GRO-3003", "Tata Sampann Toor Dal 1kg", "Tata Sampann", "Dal", _GRO, "1kg", 170, "toor dal pulses"),
        _p(20, "SKU-GRO-3004", "Madhur Pure Sugar 1kg", "Madhur", "Sugar", _GRO, "1kg", 52, "sugar"),
    ),
    ("R03", "R"): (
        _p(21, "SKU-GRO-3101", "Fortune Sunlite Sunflower Oil 1L", "Fortune", "Oil", _GRO, "1L", 135, "oil sunflower cooking"),
        _p(22, "SKU-GRO-3102", "Tata Salt 1kg", "Tata", "Salt", _GRO, "1kg", 28, "salt iodised"),
        _p(23, "SKU-GRO-3103", "MDH Deggi Mirch 100g", "MDH", "Spices", _GRO, "100g", 85, "chilli powder spice"),
        _p(24, "SKU-GRO-3104", "Everest Sambar Masala 100g", "Everest", "Spices", _GRO, "100g", 72, "sambar masala spice"),
    ),
    ("R04", "L"): (
        _p(25, "SKU-BEV-4001", "Tata Tea Gold 500g", "Tata Tea", "Tea", _BEV, "500g", 285, "tea chai"),
        _p(26, "SKU-BEV-4002", "Nescafe Classic Instant Coffee 100g", "Nescafe", "Coffee", _BEV, "100g", 330, "coffee instant"),
        _p(27, "SKU-BEV-4003", "Blue Tokai Cold Brew Beans 250g", "Blue Tokai", "Coffee", _BEV, "250g", 450, "coffee beans cold brew"),
        _p(28, "SKU-BEV-4004", "Horlicks Classic Malt 500g", "Horlicks", "Health Drinks", _BEV, "500g", 275, "horlicks malt health drink"),
    ),
    ("R04", "R"): (
        _p(29, "SKU-BEV-4101", "Real Fruit Power Mixed Fruit Juice 1L", "Real", "Juices", _BEV, "1L", 125, "juice fruit"),
        _p(30, "SKU-BEV-4102", "Coca-Cola 750ml", "Coca-Cola", "Soft Drinks", _BEV, "750ml", 40, "cola soft drink coke"),
        _p(31, "SKU-BEV-4103", "Bisleri Mineral Water 1L", "Bisleri", "Water", _BEV, "1L", 20, "water mineral"),
        _p(32, "SKU-BEV-4104", "Paper Boat Aamras 250ml", "Paper Boat", "Juices", _BEV, "250ml", 35, "mango aamras juice"),
    ),
}

_DAI, _PRO = "Dairy & Refrigerated", "Fresh Produce"

# Department shelves: (dept code, zone, levels, products - one shelf bay per product)
DEPT_SHELVES: Tuple[Tuple[str, str, int, Tuple[Product, ...]], ...] = (
    ("D01", "zone-d01", LEVELS, (
        _p(33, "SKU-DAI-5001", "Amul Taaza Toned Milk 1L", "Amul", "Milk", _DAI, "1L", 56, "milk doodh toned"),
        _p(34, "SKU-DAI-5002", "Heritage Fresh Curd 400g", "Heritage", "Curd & Yogurt", _DAI, "400g", 45, "curd dahi yogurt"),
        _p(35, "SKU-DAI-5003", "Amul Butter 100g", "Amul", "Butter, Paneer & Cheese", _DAI, "100g", 58, "butter makhan"),
        _p(36, "SKU-DAI-5004", "Milky Mist Paneer 200g", "Milky Mist", "Butter, Paneer & Cheese", _DAI, "200g", 95, "paneer cottage cheese"),
        _p(37, "SKU-DAI-5005", "Britannia Cheese Slices 200g", "Britannia", "Butter, Paneer & Cheese", _DAI, "200g", 140, "cheese slices"),
    )),
    ("P01", "zone-p01", 1, (
        _p(38, "SKU-FRU-6001", "Robusta Banana 1kg", "FreshFarm", "Fruits", _PRO, "1kg", 60, "banana kela fruit"),
        _p(39, "SKU-FRU-6002", "Shimla Apple 1kg", "FreshFarm", "Fruits", _PRO, "1kg", 180, "apple seb fruit"),
        _p(50, "SKU-FRU-6003", "Alphonso Mango 1kg", "FreshFarm", "Fruits", _PRO, "1kg", None, "mango aam fruit seasonal"),
    )),
    ("P02", "zone-p02", 1, (
        _p(40, "SKU-VEG-6101", "Hybrid Tomato 1kg", "FreshFarm", "Vegetables", _PRO, "1kg", 40, "tomato tamatar vegetable"),
        _p(41, "SKU-VEG-6102", "Onion 1kg", "FreshFarm", "Vegetables", _PRO, "1kg", 45, "onion pyaz vegetable"),
    )),
    ("P03", "zone-p03", 1, (_p(42, "SKU-PLT-6201", "Money Plant in Ceramic Pot", "GreenLeaf", "Potted Plants", "Plants", "1 pc", 249, "plant pot indoor"),)),
    ("M01", "zone-m01", 1, (_p(43, "SKU-MET-7001", "Fresh Chicken Curry Cut 500g", "Fresh Counter", "Poultry", "Meat & Poultry", "500g", 140, "chicken poultry meat"),)),
    ("M02", "zone-m02", 1, (_p(44, "SKU-SEA-7101", "Fresh Seer Fish Slices 500g", "Fresh Counter", "Seafood", "Seafood", "500g", 520, "fish seafood seer vanjaram"),)),
    ("B01", "zone-b01", 1, (
        _p(45, "SKU-BAK-8001", "Artisan Country Sourdough Loaf", "In-store Bakery", "Bread", "Bakery & Hot Food", "500g", 180, "bread sourdough loaf"),
        _p(46, "SKU-BAK-8002", "Veg Puff", "In-store Bakery", "Hot Food", "Bakery & Hot Food", "1 pc", 25, "puff takeaway snack"),
    )),
    ("L01", "zone-l01", 1, (_p(47, "SKU-DEL-9001", "Mango Pickle 500g", "Deli Counter", "Pickles", "Deli & Pickles", "500g", 160, "pickle achar mango"),)),
    ("F01", "zone-f01", 1, (_p(48, "SKU-CHL-9101", "Epigamia Greek Yogurt 400g", "Epigamia", "Chilled", "Chilled Display", "400g", 120, "greek yogurt chilled"),)),
)


# Stocked in the catalogue but not placed on any shelf yet (new listing)
UNMAPPED_PRODUCTS: Tuple[Product, ...] = (
    _p(49, "SKU-GRM-9901", "Imported Black Truffle Oil 250ml", "Urbani", "Gourmet", "Gourmet & Imported", "250ml", 1450, "truffle oil gourmet"),
)

# Further products sharing a shelf bay with the bay's main product (shelf code -> products)
SHARED_BAY_PRODUCTS: Dict[str, Tuple[Product, ...]] = {
    "D01-B01": (
        _p(51, "SKU-MLK-5101", "Aavin Toned Milk 500ml", "Aavin", "Milk", _DAI, "500ml", 25, "milk doodh toned"),
        _p(52, "SKU-MLK-5102", "Amul Gold Full Cream Milk 500ml", "Amul", "Milk", _DAI, "500ml", 34, "milk doodh full cream"),
    ),
}


class ShelfDef(NamedTuple):
    id: str
    code: str  # rack-face-bay (R01-L-B02) or dept / dept-bay
    department: str
    category: str
    location: str
    levels: int
    capacity_units: int
    zone_id: str
    camera_code: Optional[str]
    product: Product  # stocked on every level


def all_shelves() -> Tuple[ShelfDef, ...]:
    shelves: List[ShelfDef] = []
    for (rack, face), products in RACK_FACES.items():
        for bay, product in enumerate(products, start=1):
            code = f"{rack}-{face}-B{bay:02d}"
            shelves.append(ShelfDef(f"shf-{code.lower()}", code, product.department, product.category,
                                    f"Rack {rack}, {'left' if face == 'L' else 'right'} face, bay {bay:02d}", LEVELS,
                                    LEVELS * UNITS_PER_LEVEL, f"zone-{rack.lower()}", SHELF_CAMERA[rack], product))
    for dept, zone, levels, products in DEPT_SHELVES:
        for bay, product in enumerate(products, start=1):
            code = f"{dept}-B{bay:02d}" if len(products) > 1 else dept
            shelves.append(ShelfDef(f"shf-{code.lower()}", code, product.department, product.category, f"{dept}, bay {bay:02d}" if len(products) > 1 else dept,
                                    levels, levels * UNITS_PER_LEVEL, zone, None, product))
    return tuple(shelves)


def all_products() -> Tuple[Product, ...]:
    shared = tuple(p for ps in SHARED_BAY_PRODUCTS.values() for p in ps)
    return tuple(s.product for s in all_shelves()) + shared + UNMAPPED_PRODUCTS


def level_address(shelf_code: str, level: int) -> str:
    """R01-L-B02 + level 3 -> R01-L-B02-S03"""
    return f"{shelf_code}-S{level:02d}"


# Fixture stock per shelf (units visible across all levels) so the inventory screens show every state; every other shelf is ~full.
FIXTURE_DETECTED: Dict[str, int] = {
    "R01-L-B02": 0,    # KitKat bay empty
    "R03-R-B01": 6,    # sunflower oil running low
    "R02-R-B01": 14,   # Maggi lowish
    "D01-B01": 9,      # milk door low (cold stock)
    "R04-R-B03": 21,
}


# Perimeter walkways that reach the department zones (x, y, join): `join` links that waypoint to the nearest rack-lane / cross-aisle node.
# West: dairy bank + produce; north: meat, seafood, bakery; east: deli + chilled. All run through free floor (no shelf footprint).
WALKWAYS: Tuple[Tuple[Tuple[float, float, bool], ...], ...] = (
    ((114, 190, False), (114, 470, False), (300, 470, True)),
    ((300, 135, False), (300, 470, False)),
    ((300, 135, False), (357, 135, True), (457.5, 135, True), (568.5, 135, True), (679.5, 135, True), (780, 135, True), (1000, 135, False)),
    ((830, 135, False), (830, 470, False), (830, 518, True)),
)
