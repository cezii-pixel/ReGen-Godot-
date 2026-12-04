extends SceneTree

const PatchGuard = preload("res://addons/regen_ai/patch_guard.gd")

func _initialize() -> void:
    var cases := [
        {"path": "res://project.godot", "allowed": true},
        {"path": "res://scenes/main.tscn", "allowed": true},
        {"path": "res://scripts/player.gd", "allowed": true},
        {"path": "res://docs/README.md", "allowed": true},
        {"path": "res://data/settings.json", "allowed": true},
        {"path": "res://secrets.json", "allowed": false},
        {"path": "res://config/credentials.json", "allowed": false},
        {"path": "res://android/google-services.json", "allowed": false},
        {"path": "res://config/id_rsa.txt", "allowed": false},
        {"path": "res://images/icon.png", "allowed": false},
        {"path": "res://.env", "allowed": false},
        {"path": "res://.regen-ai-backups/backup.gd", "allowed": false},
        {"path": "res://scripts/../private.gd", "allowed": false},
        {"path": "res://scripts\\private.gd", "allowed": false},
        {"path": "res://C:/private.gd", "allowed": false},
        {"path": "file:///tmp/private.gd", "allowed": false},
        {"path": "res://scripts//player.gd", "allowed": false}
    ]
    for test_case in cases:
        var actual := PatchGuard.is_allowed_path(str(test_case["path"]))
        if actual != bool(test_case["allowed"]):
            push_error("Patch guard mismatch for " + str(test_case["path"]))
            quit(1)
            return
    var secret_sample := "OPENROUTER_API_KEY=sk-proj-0123456789abcdef0123456789abcdef\npassword: \"local-db-password\"\nAuthorization: Bearer eyJabcdefghijklm.abcdefghijklm.abcdefghijklm"
    var redacted := PatchGuard.redact_sensitive_text(secret_sample)
    for secret_value in ["sk-proj-0123456789abcdef0123456789abcdef", "local-db-password", "eyJabcdefghijklm.abcdefghijklm.abcdefghijklm"]:
        if redacted.contains(secret_value):
            push_error("Secret redaction leaked a sensitive value: " + secret_value.left(8))
            quit(1)
            return
    if not redacted.contains("[REDACTED]"):
        push_error("Secret redaction did not mark sensitive fields.")
        quit(1)
        return

    var config := ConfigFile.new()
    var config_error := config.load("res://project.godot")
    if config_error != OK:
        push_error("project.godot failed ConfigFile validation.")
        quit(1)
        return
    var enabled_plugins: PackedStringArray = config.get_value("editor_plugins", "enabled", PackedStringArray())
    if not enabled_plugins.has("res://addons/regen_ai/plugin.cfg"):
        push_error("The ReGen AI editor plugin is not enabled in the validation project.")
        quit(1)
        return
    print("Ziyu patch guard and project configuration tests passed.")
    quit(0)
