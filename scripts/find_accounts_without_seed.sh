ACCOUNT_PATTERN=".*pub checkpoint: Account.*"
find . -name "*.rs" -type f -exec grep --color --with-filename -B4 -n "$ACCOUNT_PATTERN" {} \;