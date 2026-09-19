with open('app.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

print(f"Total lines in app.js: {len(lines)}")
for i, line in enumerate(lines, 1):
    if any(k in line for k in ['poll', 'setInterval', 'setTimeout', 'clipboard', 'cursor', 'setView', 'MediaFetcherUI', 'btn-auto-paste', 'fetcher', 'btn-analyze-stream']):
        safe_line = line.rstrip()[:120].encode('ascii', errors='replace').decode('ascii')
        print(f"{i:4d}: {safe_line}")
