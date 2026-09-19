with open('styles.css', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if 'cursor' in line or 'fetcher' in line or 'btn-analyze' in line or 'interceptor' in line:
            print(f'{i}: {line.strip()}')
