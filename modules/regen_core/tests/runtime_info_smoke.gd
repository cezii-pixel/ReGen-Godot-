extends SceneTree


func _initialize() -> void:
	var failures: Array[String] = []

	var info := ReGenRuntimeInfo.new()
	if info.get_product_name() != "ReGen Engine":
		failures.append("Unexpected product name: " + info.get_product_name())
	if info.get_product_version() != "4.8.0-dev":
		failures.append("Unexpected product version: " + info.get_product_version())
	if info.get_upstream_name() != "Godot Engine":
		failures.append("Unexpected upstream name: " + info.get_upstream_name())
	if info.get_upstream_version() != "4.8-rc":
		failures.append("Unexpected upstream version: " + info.get_upstream_version())

	var manager := ReGenResourceManager.new()
	var resource_a: Resource = manager.load_resource("res://resource_fixture.tres")
	if resource_a == null:
		failures.append("ResourceManager failed to load the fixture resource.")
	else:
		var resource_b: Resource = manager.load_resource("res://resource_fixture.tres")
		var cached: Resource = manager.get_cached_resource("res://resource_fixture.tres")
		if resource_b == null or resource_b.get_instance_id() != resource_a.get_instance_id():
			failures.append("Repeated loads did not reuse the cached resource.")
		if cached == null or cached.get_instance_id() != resource_a.get_instance_id():
			failures.append("Cached lookup did not return the loaded resource.")
		if manager.get_cached_resource_count() != 1:
			failures.append("Unexpected resource cache count after load.")

		if not manager.unload_resource("res://resource_fixture.tres"):
			failures.append("ResourceManager failed to evict the fixture.")
		if manager.get_cached_resource_count() != 0:
			failures.append("Resource cache was not empty after eviction.")
		if resource_a.get_instance_id() == 0:
			failures.append("External Resource reference did not remain valid after eviction.")

	manager.clear_cache()
	if manager.get_cached_resource_count() != 0:
		failures.append("ResourceManager clear_cache did not empty the cache.")

	if not failures.is_empty():
		for failure in failures:
			push_error(failure)
		quit(1)
		return

	print("ReGen core module smoke test passed.")
	quit(0)
