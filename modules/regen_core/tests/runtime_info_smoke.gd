extends SceneTree


func _initialize() -> void:
	var info := ReGenRuntimeInfo.new()
	var failures: Array[String] = []

	if info.get_product_name() != "ReGen Engine":
		failures.append("Unexpected product name: " + info.get_product_name())
	if info.get_product_version() != "4.8.0-dev":
		failures.append("Unexpected product version: " + info.get_product_version())
	if info.get_upstream_name() != "Godot Engine":
		failures.append("Unexpected upstream name: " + info.get_upstream_name())
	if info.get_upstream_version() != "4.8-rc":
		failures.append("Unexpected upstream version: " + info.get_upstream_version())

	if not failures.is_empty():
		for failure in failures:
			push_error(failure)
		quit(1)
		return

	print("ReGenRuntimeInfo smoke test passed.")
	quit(0)
