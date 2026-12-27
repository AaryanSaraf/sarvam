"""The bill on the design canvas, for trying PaiSay without one of your own."""

from server.splits.draft import Draft, Extra, Item

_LINES = [
    ("Paneer Tikka", 1, 360_00),
    ("Chicken Biryani", 1, 380_00),
    ("Dal Makhani", 1, 280_00),
    ("Butter Naan", 4, 240_00),
    ("Coke", 3, 180_00),
    ("Gulab Jamun", 2, 160_00),
]
BILL = Draft(
    place="Nukkad Kitchen",
    items=[
        Item(id=f"i{n}", name=name, quantity=quantity, amount=amount)
        for n, (name, quantity, amount) in enumerate(_LINES, 1)
    ],
    extras=[Extra(id="x1", kind="charge", name="GST 5%", amount=80_00, printed=True)],
    total=1680_00,
    category="food",
)
