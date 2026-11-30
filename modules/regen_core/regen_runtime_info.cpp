/**************************************************************************/
/*  regen_runtime_info.cpp                                                */
/**************************************************************************/
/* ReGen Engine runtime identity API.                                    */
/* Copyright (c) 2026 ReGen contributors.                                */
/* Distributed under the MIT License.                                    */
/**************************************************************************/

#include "regen_runtime_info.h"

#include "core/object/class_db.h"
#include "core/string/ustring.h"
#include "core/version.h"

void ReGenRuntimeInfo::_bind_methods() {
	ClassDB::bind_method(D_METHOD("get_product_name"), &ReGenRuntimeInfo::get_product_name);
	ClassDB::bind_method(D_METHOD("get_product_version"), &ReGenRuntimeInfo::get_product_version);
	ClassDB::bind_method(D_METHOD("get_upstream_name"), &ReGenRuntimeInfo::get_upstream_name);
	ClassDB::bind_method(D_METHOD("get_upstream_version"), &ReGenRuntimeInfo::get_upstream_version);
}

String ReGenRuntimeInfo::get_product_name() const {
	return GODOT_VERSION_NAME;
}

String ReGenRuntimeInfo::get_product_version() const {
	return itos(GODOT_VERSION_MAJOR) + "." + itos(GODOT_VERSION_MINOR) + "." + itos(GODOT_VERSION_PATCH) +
			"-" + GODOT_VERSION_STATUS;
}

String ReGenRuntimeInfo::get_upstream_name() const {
	return "Godot Engine";
}

String ReGenRuntimeInfo::get_upstream_version() const {
	return "4.8-rc";
}
