import redis
import json
import random
import time

# Redis connection
redis_client = redis.StrictRedis(host='localhost', port=6379, decode_responses=True)

# Stream name
stream_name = "mock_prices"

# Check if the stream exists (by checking its length)
if not redis_client.exists(stream_name):
    print(f"Stream '{stream_name}' does not exist. Creating it...")
    redis_client.xadd(stream_name, {"player": "init", "prize": 0})

# List of player names
players = ["phil", "john", "mike", "anna", "sara"]

# Function to publish random messages
def publish_mock_prices():
    while True:
        message = {
            "player": random.choice(players),
            "prize": random.randint(0, 10000)
        }
        redis_client.xadd(stream_name, message)
        print(f"Published: {message}")
        time.sleep(1)  # Adjust delay as needed

if __name__ == "__main__":
    publish_mock_prices()
