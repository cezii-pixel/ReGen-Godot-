extends SceneTree


func _initialize() -> void:
    var info := ReGenRuntimeInfo.new()

    assert(info.get_product_name() == "ReGen Engine")
    assert(info.get_product_version() == "4.8.0-dev")
    assert(info.get_upstream_name() == "Godot Engine")
    assert(info.get_upstream_version() == "4.8-rc")

    print("ReGenRuntimeInfo smoke test passed.")
    quit()
