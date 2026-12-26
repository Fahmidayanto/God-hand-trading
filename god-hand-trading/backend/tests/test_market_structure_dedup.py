from app.api.v1.agents import _dedup_structure_points


def test_dedup_structure_points_removes_same_timestamp_and_sorts():
    points = [
        {
            "time": "2026.11.30 19:00:00",
            "timestamp": 1796065200,
            "price": 1.08640,
            "type": "LL",
            "direction": "BEARISH",
            "timeframe": "M15",
            "status": "Updated",
            "previous_price": 1.09040,
        },
        {
            "time": "2026.11.30 19:00:00",
            "timestamp": 1796065200,
            "price": 1.08640,
            "type": "LL",
            "direction": "UPDATE",
            "timeframe": "M15",
            "status": "Accepted",
            "previous_price": None,
        },
        {
            "time": "2026.11.27 07:30:00",
            "timestamp": 1795851000,
            "price": 1.09865,
            "type": "HH",
            "direction": "UPDATE",
            "timeframe": "M15",
            "status": "Accepted",
            "previous_price": None,
        },
    ]

    result = _dedup_structure_points(points, decimals=5)

    assert len(result) == 2
    assert result[0]["timestamp"] == 1795851000
    assert result[1]["timestamp"] == 1796065200
    # Pertahankan entry yang punya previous_price / status non-Accepted pertama
    assert result[1]["status"] == "Updated"
