extends RefCounted
class_name ReGenPatchGuard

const ALLOWED_EXTENSIONS := [".gd", ".tscn", ".tres", ".gdshader", ".gdshaderinc", ".cs", ".json", ".cfg", ".md", ".txt"]

static func is_allowed_path(path: String) -> bool:
    if not path.begins_with("res://") or path.contains("\\") or path.contains(".."):
        return false
    if path == "res://project.godot":
        return true
    var relative := path.trim_prefix("res://")
    if relative.is_empty() or relative.begins_with(".") or relative.contains(":"):
        return false
    for part in relative.split("/"):
        if part.is_empty() or part.begins_with(".") or part in [".git", ".godot"]:
            return false
    var basename := relative.get_file().to_lower()
    var sensitive_names := [
        ".env", "secret", "credential", "service-account", "google-services",
        "firebase-adminsdk", "id_rsa", "id_ed25519", "private-key", "private_key",
        "keystore", "signing-key", "signing_key", "auth-token", "auth_token",
        "access-token", "access_token", "refresh-token", "refresh_token"
    ]
    for sensitive_name in sensitive_names:
        if basename.contains(sensitive_name):
            return false
    var extension := "." + relative.get_extension().to_lower()
    return extension in ALLOWED_EXTENSIONS


static func redact_sensitive_text(value: String) -> String:
    var output := value
    var rules := [
        [
            "(?i)([\"']?(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|client[_-]?secret|secret|password|passwd|authorization|private[_-]?key|signing[_-]?key|database[_-]?url|connection[_-]?string|service[_-]?role[_-]?key|owner[_-]?(?:code|email)|token_hash|password_hash|credential|_authToken)[\"']?\\s*[:=]\\s*[\"']?)[^\"'\\r\\n,}]+",
            "$1[REDACTED]"
        ],
        [
            "(?i)(authorization\\s*:\\s*(?:bearer|basic)\\s+)[A-Za-z0-9._~+/-]+=*",
            "$1[REDACTED]"
        ],
        [
            "(?i)-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\\s\\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----",
            "[REDACTED PRIVATE KEY]"
        ],
        [
            "(?i)\\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|rg_live_[a-f0-9]{20,})\\b",
            "[REDACTED TOKEN]"
        ],
        [
            "\\beyJ[A-Za-z0-9_-]{12,}\\.[A-Za-z0-9_-]{12,}\\.[A-Za-z0-9_-]{12,}\\b",
            "[REDACTED JWT]"
        ],
        [
            "(?i)(://[^:/\\s]+:)[^@/\\s]+(@)",
            "$1[REDACTED]$2"
        ]
    ]
    for rule in rules:
        var expression := RegEx.new()
        if expression.compile(str(rule[0])) == OK:
            output = expression.sub(output, str(rule[1]), true)
    return output
