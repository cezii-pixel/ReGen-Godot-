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
    var extension := "." + relative.get_extension()
    return extension in ALLOWED_EXTENSIONS
