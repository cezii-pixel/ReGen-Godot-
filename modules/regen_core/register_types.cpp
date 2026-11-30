/**************************************************************************/
/*  register_types.cpp                                                    */
/**************************************************************************/
/* ReGen Engine module registration.                                     */
/* Copyright (c) 2026 ReGen contributors.                                */
/**************************************************************************/

#include "register_types.h"

#include "core/object/class_db.h"
#include "regen_runtime_info.h"
#include "regen_resource_manager.h"

void initialize_regen_core_module(ModuleInitializationLevel p_level) {
	if (p_level == MODULE_INITIALIZATION_LEVEL_SCENE) {
		GDREGISTER_CLASS(ReGenRuntimeInfo);
		GDREGISTER_CLASS(ReGenResourceManager);
	}
}

void uninitialize_regen_core_module(ModuleInitializationLevel p_level) {
	if (p_level != MODULE_INITIALIZATION_LEVEL_SCENE) {
		return;
	}
}
