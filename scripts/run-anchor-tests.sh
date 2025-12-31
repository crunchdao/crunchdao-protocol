#!/usr/bin/env bash

# Re-exec under bash if the script was started with a different shell or bash POSIX mode.
if [ -z "${BASH_VERSION:-}" ]; then
  exec /usr/bin/env bash "$0" "$@"
fi

if shopt -oq posix; then
  exec /usr/bin/env bash "$0" "$@"
fi

set -euo pipefail

ROOT_DIR=$(git rev-parse --show-toplevel)
cd "$ROOT_DIR"
TARGET_DIR="${ROOT_DIR}/target"
VALIDATOR_BIND_ADDRESS=""
VALIDATOR_RPC_URL=""
VALIDATOR_LEDGER_BASE=""
VALIDATOR_ACCOUNTS=()
VALIDATOR_CLONES=()
PROVIDER_WALLET_PATH=""
PROVIDER_WALLET_PUBKEY=""

usage() {
  cat <<'EOF'
Usage: run-anchor-tests.sh [OPTIONS] [TEST...]

Options:
  -p, --parallel N   Maximum number of tests to run in parallel (default: 3)
  -h, --help         Show this help message

When no tests are provided, all files in the root tests/ directory will be executed.
EOF
}

PARALLELISM=${ANCHOR_TEST_PARALLELISM:-3}
TESTS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -p|--parallel)
      if [[ $# -lt 2 ]]; then
        echo "Missing value for $1" >&2
        usage
        exit 1
      fi
      PARALLELISM="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      TESTS+=("$1")
      shift
      ;;
  esac
done

if [[ ${#TESTS[@]} -eq 0 ]]; then
  while IFS= read -r test_file; do
    TESTS+=("$test_file")
  done < <(find "$ROOT_DIR/tests" -maxdepth 1 -type f \( -name "*.ts" -o -name "*.rs" \) | sort)
fi

if [[ ${#TESTS[@]} -eq 0 ]]; then
  echo "No Anchor tests found in tests/."
  exit 0
fi

load_validator_config() {
  local config_file="${ROOT_DIR}/Anchor.toml"

  while IFS='=' read -r key value; do
    case "$key" in
      bind_address)
        VALIDATOR_BIND_ADDRESS="$value"
        ;;
      url)
        VALIDATOR_RPC_URL="$value"
        ;;
      ledger)
        if [[ -n "$value" ]]; then
          if [[ "$value" == /* ]]; then
            VALIDATOR_LEDGER_BASE="$value"
          else
            VALIDATOR_LEDGER_BASE="${ROOT_DIR}/${value}"
          fi
        fi
        ;;
      account)
        local address=""
        local filepath=""
        IFS='|' read -r address filepath <<<"$value"
        if [[ -n "$filepath" && "$filepath" != /* ]]; then
          filepath="${ROOT_DIR}/${filepath}"
        fi
        VALIDATOR_ACCOUNTS+=("${address}|${filepath}")
        ;;
      clone)
        VALIDATOR_CLONES+=("$value")
        ;;
      provider_wallet)
        if [[ -n "$value" ]]; then
          if [[ "$value" == /* ]]; then
            PROVIDER_WALLET_PATH="$value"
          else
            PROVIDER_WALLET_PATH="${ROOT_DIR}/${value}"
          fi
        fi
        ;;
      *)
        ;;
    esac
  done < <(python3 - "${config_file}" <<'PY'
import sys

config_path = sys.argv[1]

def strip_value(raw):
    raw = raw.strip()
    if raw.startswith('"') and raw.endswith('"'):
        return raw[1:-1]
    return raw

state = None
current = None
accounts = []
clones = []
validator = {}
provider = {}

with open(config_path, "r", encoding="utf-8") as fh:
    for raw in fh:
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.startswith("["):
            if line == "[test.validator]":
                state = "validator"
                current = validator
            elif line == "[provider]":
                state = "provider"
                current = provider
            elif line == "[[test.validator.account]]":
                state = "account"
                current = {}
                accounts.append(current)
            elif line == "[[test.validator.clone]]":
                state = "clone"
                current = {}
                clones.append(current)
            else:
                state = None
                current = None
            continue
        if state is None:
            continue
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = strip_value(value)
        current[key] = value

if validator:
    for k in ("bind_address", "url", "ledger"):
        v = validator.get(k, "")
        if v:
            print(f"{k}={v}")

if provider:
    wallet = provider.get("wallet")
    if wallet:
        print(f"provider_wallet={wallet}")

for account in accounts:
    address = account.get("address")
    filename = account.get("filename")
    if address and filename:
        print(f"account={address}|{filename}")

for clone in clones:
    address = clone.get("address")
    if address:
        print(f"clone={address}")
PY
)

  if [[ -z "$VALIDATOR_LEDGER_BASE" ]]; then
    VALIDATOR_LEDGER_BASE="${TARGET_DIR}/test-ledger"
  fi

  if [[ -n "$PROVIDER_WALLET_PATH" ]]; then
    if [[ -f "$PROVIDER_WALLET_PATH" ]]; then
      PROVIDER_WALLET_PUBKEY=$(solana-keygen pubkey "$PROVIDER_WALLET_PATH")
    else
      echo "Warning: Provider wallet file ${PROVIDER_WALLET_PATH} not found" >&2
      PROVIDER_WALLET_PATH=""
      PROVIDER_WALLET_PUBKEY=""
    fi
  fi
}

load_validator_config

if ! [[ "$PARALLELISM" =~ ^[0-9]+$ ]] || (( PARALLELISM <= 0 )); then
  echo "Parallelism must be a positive integer (got: $PARALLELISM)" >&2
  exit 1
fi

echo "Building Anchor programs once..."
anchor build

wait_for_rpc() {
  local rpc_port="$1"
  local retries=60

  while (( retries > 0 )); do
    if solana -u "http://127.0.0.1:${rpc_port}" slot >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
    retries=$((retries - 1))
  done

  return 1
}

run_single_test() {
  local test_file="$1"
  local rpc_port="$2"
  local log_dir="${TARGET_DIR}"
  local log_file="${log_dir}/anchor-validator-${rpc_port}.log"
  local rpc_url="http://127.0.0.1:${rpc_port}"
  local ledger_path="${VALIDATOR_LEDGER_BASE}-${rpc_port}"
  local faucet_port=$((rpc_port + 1000))

  rm -rf "${ledger_path}"
  mkdir -p "${ledger_path}"

  local validator_cmd=(solana-test-validator --reset --limit-ledger-size 1 --quiet)
  validator_cmd+=(--rpc-port "${rpc_port}")
  validator_cmd+=(--ledger "${ledger_path}")
  validator_cmd+=(--faucet-port "${faucet_port}")

  if [[ -n "$VALIDATOR_BIND_ADDRESS" ]]; then
    validator_cmd+=(--bind-address "${VALIDATOR_BIND_ADDRESS}")
  fi

  if [[ -n "$VALIDATOR_RPC_URL" ]]; then
    validator_cmd+=(--url "${VALIDATOR_RPC_URL}")
  fi

  for entry in "${VALIDATOR_ACCOUNTS[@]}"; do
    IFS='|' read -r account_addr account_file <<<"$entry"
    if [[ -n "$account_addr" && -n "$account_file" ]]; then
      validator_cmd+=(--account "${account_addr}" "${account_file}")
    fi
  done

  for clone in "${VALIDATOR_CLONES[@]}"; do
    if [[ -n "$clone" ]]; then
      validator_cmd+=(--clone "${clone}")
    fi
  done

  mkdir -p "${log_dir}"

  "${validator_cmd[@]}" >"${log_file}" 2>&1 &
  local validator_pid=$!

  cleanup_validator() {
    if kill -0 "${validator_pid}" >/dev/null 2>&1; then
      kill "${validator_pid}" >/dev/null 2>&1 || true
    fi
    wait "${validator_pid}" 2>/dev/null || true
    rm -rf "${ledger_path}"
  }
  trap cleanup_validator RETURN

  if ! wait_for_rpc "${rpc_port}"; then
    echo "Validator on port ${rpc_port} did not start in time for ${test_file}" >&2
    return 1
  fi

  if [[ -n "$PROVIDER_WALLET_PUBKEY" ]]; then
    if ! solana -u "${rpc_url}" airdrop 200 "${PROVIDER_WALLET_PUBKEY}" >/dev/null 2>&1; then
      echo "Warning: Unable to airdrop to provider wallet ${PROVIDER_WALLET_PUBKEY} on port ${rpc_port}" >&2
    fi
  fi

  echo "Running ${test_file} (validator port ${rpc_port})"
  if ANCHOR_PROVIDER_URL="${rpc_url}" \
    anchor test "${test_file}" \
      --skip-build \
      --skip-local-validator \
      --provider.cluster "${rpc_url}"; then
    echo "Finished ${test_file}"
  else
    echo "Test ${test_file} failed (see ${log_file})" >&2
    return 1
  fi
}

remove_job_at() {
  local idx="$1"

  if (( ${#pids[@]} == 0 )); then
    return
  fi

  local new_pids=()
  local new_tests=()
  local i=0

  for pid in "${pids[@]}"; do
    if (( i != idx )); then
      new_pids+=("$pid")
      new_tests+=("${pid_tests[$i]}")
    fi
    i=$((i + 1))
  done

  if (( ${#new_pids[@]} > 0 )); then
    pids=("${new_pids[@]}")
  else
    pids=()
  fi

  if (( ${#new_tests[@]} > 0 )); then
    pid_tests=("${new_tests[@]}")
  else
    pid_tests=()
  fi
}

reap_finished_job() {
  local idx=0

  while (( idx < ${#pids[@]} )); do
    local pid="${pids[$idx]}"
    if ! kill -0 "${pid}" >/dev/null 2>&1; then
      if wait "${pid}"; then
        remove_job_at "${idx}"
        running_jobs=$((running_jobs - 1))
        return 0
      else
        return 1
      fi
    fi
    idx=$((idx + 1))
  done

  sleep 1
  return 0
}

wait_for_available_slot() {
  while (( running_jobs >= PARALLELISM )); do
    if ! reap_finished_job; then
      return 1
    fi
  done
  return 0
}

kill_running_jobs() {
  for pid in "${pids[@]}"; do
    if kill -0 "${pid}" >/dev/null 2>&1; then
      kill "${pid}" >/dev/null 2>&1 || true
    fi
  done
}

pids=()
pid_tests=()
running_jobs=0
port_base=9000
port_offset=0

trap kill_running_jobs EXIT

for test in "${TESTS[@]}"; do
  if ! wait_for_available_slot; then
    kill_running_jobs
    exit 1
  fi

  port=$((port_base + port_offset))
  port_offset=$((port_offset + 1))

  (
    run_single_test "${test}" "${port}"
  ) &
  pid=$!
  pids+=("${pid}")
  pid_tests+=("${test}")
  running_jobs=$((running_jobs + 1))
done

while (( running_jobs > 0 )); do
  if ! reap_finished_job; then
    kill_running_jobs
    exit 1
  fi
done

trap - EXIT
echo "All Anchor tests finished successfully."
