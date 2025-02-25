import redis
import os
import sys
import json

"""
REDIS_USERNAME=<YOUR_USERNAME_HERE> REDIS_PASSWORD=<YOUR_PASSWORD_HERE>  python prize_from_redis.py 1740165865856 1740165424946 > prizes_1740165865856_1740165424946.json
"""
def create_prize_from_redis(prize):
    # timestamp is the first part of the redis id
    timestamp = str(prize[0]).split("-")[0]
    # assume prize is always a whole number in $
    prize_amount = int(prize[1]["prize"].split(".")[0])
    return {
        "timestamp": int(timestamp),
        "prizeId": prize[0],
        "player": prize[1]["player"],
        "prize": prize_amount
    }

if __name__ == "__main__":
    REDIS_HOST = os.getenv("REDIS_HOST", "185.212.80.70")
    REDIS_PORT = os.getenv("REDIS_PORT", 6379)
    REDIS_STREAM = os.getenv("REDIS_STREAM", "prod_bird_game_prizes")
    REDIS_USERNAME = os.getenv("REDIS_USERNAME", None)
    REDIS_PASSWORD = os.getenv("REDIS_PASSWORD", None)
    ssl_ca_certs = os.getenv("SSL_CA_CERTS", "./certificates/ca.crt")
    
    if REDIS_USERNAME is None:
        raise ValueError("REDIS_USERNAME is not set")
    if REDIS_PASSWORD is None:
        raise ValueError("REDIS_PASSWORD is not set")
    
    # check if cert file exists
    if not os.path.exists(ssl_ca_certs):
        raise ValueError("SSL_CA_CERTS file does not exist")
    
    r = redis.Redis(
        host=REDIS_HOST, 
        port=REDIS_PORT, 
        username=REDIS_USERNAME, 
        password=REDIS_PASSWORD,
        ssl=True,
        ssl_ca_certs=ssl_ca_certs,
        decode_responses=True)
    
    r.ping()

    #get the last 10 prizes from the sorted stream
    # read from and to from arguments
    from_ = int(sys.argv[1])
    to_ = int(sys.argv[2])
    prizes = r.xrevrange(REDIS_STREAM, from_, to_)

    for prize in prizes:
        print(json.dumps(create_prize_from_redis(prize)))
