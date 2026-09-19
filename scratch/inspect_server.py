with open('server.py', 'r', encoding='utf-8') as f:
    lines = f.readlines()

print(f"Total lines in server.py: {len(lines)}")
for i, line in enumerate(lines, 1):
    if any(k in line for k in ['TASKS', 'ThreadPoolExecutor', '/api/fetch', 'def _media_worker', 'def _find_output_file', 'RLock', 'task_lock', 'def set_task', 'def get_task']):
        print(f"{i:4d}: {line.rstrip()[:100]}")
