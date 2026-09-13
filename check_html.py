content = open("index.html", encoding="utf-8").read()
checks = [
    ("media-card-cols class", 'class="media-card-cols"'),
    ("media-card-left class", 'class="media-card-left"'),
    ("media-card-right class", 'class="media-card-right"'),
    ("options-frost-box class", 'class="options-frost-box"'),
    ("playlist-banner class", 'class="playlist-banner"'),
    ("smart-actions-wrap class", 'class="smart-actions-wrap"'),
    ("crop-start with time-input", 'class="time-input" id="crop-start"'),
    ("media-title-glow class", 'media-title-glow'),
    ("btn-download btn-glass", 'btn-download btn-glass'),
    ("fx-pill active", 'fx-pill active'),
    ("toggle-container class", 'class="toggle-container"'),
    ("cyber-switch class", 'class="cyber-switch"'),
    ("playlist-download-all hidden", 'id="playlist-download-all" value="false"'),
    ("pill-single fx-pill", 'id="pill-single"'),
    ("pill-all fx-pill", 'id="pill-all"'),
    ("cropper-fields-container", 'id="cropper-fields-container"'),
    ("Aether placeholder present", "Paste link (YouTube, TikTok, Instagram, FB, Pinterest...)"),
]
all_ok = True
for name, marker in checks:
    found = marker in content
    status = "OK" if found else "MISSING"
    if not found: all_ok = False
    print(f"  [{status}] {name}")

print()
if all_ok:
    print("All checks passed!")
else:
    print("Some items are MISSING - review the HTML.")
