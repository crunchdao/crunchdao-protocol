"""
python script that writes random prizes to standard output

export type Prize = {
  timestamp: number;
  prizeId: string;
  player: string;
  prize: number;
};

"""

import json
import random
import time
import uuid

def generate_prize():
    return {
        "timestamp": int(time.time() * 1000),
        "prizeId": str(uuid.uuid4()),
        "player": "model1",
        "prize": random.randint(1, 1000),
    }


if __name__ == "__main__":
    for i in range(10):
        prize = generate_prize()
        print(json.dumps(prize))
