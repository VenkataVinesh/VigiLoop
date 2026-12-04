"""Synthetic demo messages. Suspicious domains use the reserved .example suffix."""
REPORTS = [
    "Swiss Post: your parcel is held. Pay the CHF 2.90 customs fee within 24 hours at https://parcel-check.example/pay?t=abc",
    "Die Post: your delivery could not be completed. A small payment is required immediately: parcel-check.example/redeliver",
    "Package notice from Swiss Post. Settle the outstanding fee today or it is returned. Act now: http://parcel-check.example",
]
FOURTH = "Hello, we tried to drop off your shipment this morning. Arrange a new slot here: https://parcel-check.example/slot"
LOOKALIKE = "Swiss Post: your parcel arrives tomorrow. You can follow it on https://www.post.ch/track"
