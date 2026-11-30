import path from "node:path";
import { spawn } from "node:child_process";
import { access, lstat, mkdir, realpath } from "node:fs/promises";

const MAX_OUTPUT = 64 * 1024;
const MAX_TIMEOUT = 10 * 60 * 1000;
const MODEL_EXTENSIONS = new Set([".glb", ".gltf", ".fbx", ".obj"]);
const q = value => JSON.stringify(value);

export function buildBlenderPlan({ operation, projectRoot, assetPath, outputPath, frames = 120 }) {
  if (!path.isAbsolute(projectRoot)) throw new Error("Project root must be absolute.");
  if (operation === "version") return { args: ["--version"], script: null, outputPath: null };
  if (!["setup_scene", "import_asset", "animate_turntable", "render_preview", "export_glb"].includes(operation)) throw new Error("Unsupported Blender operation.");
  if (operation === "import_asset") {
    if (typeof assetPath !== "string" || assetPath.length > 240 || assetPath.startsWith("/") || assetPath.includes("\\") || assetPath.split("/").some(p => !p || p === "." || p === "..") || !assetPath.startsWith("assets/models/") || !MODEL_EXTENSIONS.has(path.extname(assetPath).toLowerCase())) throw new Error("Model imports are restricted to supported files under assets/models/.");
  }
  if (operation === "render_preview" || operation === "export_glb") {
    if (typeof outputPath !== "string" || outputPath.length > 240 || outputPath.startsWith("/") || outputPath.includes("\\") || outputPath.split("/").some(p => !p || p === "." || p === "..") || !outputPath.startsWith("builds/")) throw new Error("Output must be a safe relative path under builds/.");
    if (operation === "render_preview" && path.extname(outputPath).toLowerCase() !== ".png") throw new Error("Preview output must be PNG.");
    if (operation === "export_glb" && path.extname(outputPath).toLowerCase() !== ".glb") throw new Error("GLB output must use the .glb extension.");
  }
  if (operation === "animate_turntable" && (!Number.isInteger(frames) || frames < 24 || frames > 600)) throw new Error("Animation length must be 24 to 600 frames.");
  const py = [];
  py.push("import bpy, os, math");
  py.push("from mathutils import Vector");
  py.push("op = " + q(operation));
  py.push("root = " + q(path.resolve(projectRoot)));
  py.push("asset = " + q(assetPath || ""));
  py.push("out = " + q(outputPath || ""));
  py.push("frames = " + String(frames));
  py.push("scene_file = os.path.join(root, '.regen', 'blender_scene.blend')");
  py.push("os.makedirs(os.path.dirname(scene_file), exist_ok=True)");
  py.push("if op not in ('setup_scene', 'version'):");
  py.push("    if not os.path.isfile(scene_file): raise RuntimeError('Run setup_scene before other Blender operations')");
  py.push("    bpy.ops.wm.open_mainfile(filepath=scene_file)");
  py.push("def safe_path(rel):");
  py.push("    p = os.path.realpath(os.path.join(root, rel))");
  py.push("    if os.path.commonpath([root, p]) != root: raise RuntimeError('Path escaped project root')");
  py.push("    return p");
  py.push("if op == 'setup_scene':");
  py.push("    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)");
  py.push("    bpy.ops.mesh.primitive_plane_add(size=20, location=(0,0,0)); bpy.context.object.name='ReGen_Ground'");
  py.push("    bpy.ops.object.shade_smooth()");
  py.push("    bpy.ops.object.camera_add(location=(8,-10,7)); cam=bpy.context.object; cam.name='ReGen_Camera'");
  py.push("    direction=Vector((0,0,1))-cam.location; cam.rotation_euler=direction.to_track_quat('-Z','Y').to_euler(); cam.data.lens=42; bpy.context.scene.camera=cam");
  py.push("    for name, loc, power, size in [('ReGen_Key',(4,-4,8),1800,6),('ReGen_Fill',(-5,-2,4),900,5),('ReGen_Rim',(0,5,6),1300,4)]:");
  py.push("        bpy.ops.object.light_add(type='AREA', location=loc); light=bpy.context.object; light.name=name; light.data.energy=power; light.data.shape='DISK'; light.data.size=size; light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler()");
  py.push("    scene=bpy.context.scene; scene.render.engine='BLENDER_EEVEE_NEXT' if bpy.app.version >= (4,2,0) else 'BLENDER_EEVEE'; scene.render.resolution_x=1280; scene.render.resolution_y=720; scene.render.resolution_percentage=100");
  py.push("    world=bpy.data.worlds.new('ReGen_World') if not bpy.data.worlds else bpy.data.worlds[0]; scene.world=world; world.use_nodes=True; world.node_tree.nodes['Background'].inputs['Color'].default_value=(0.055,0.07,0.1,1); world.node_tree.nodes['Background'].inputs['Strength'].default_value=0.35");
  py.push("    bpy.ops.wm.save_as_mainfile(filepath=scene_file)");
  py.push("elif op == 'import_asset':");
  py.push("    p=safe_path(asset); ext=os.path.splitext(p)[1].lower()");
  py.push("    if not os.path.isfile(p): raise RuntimeError('Model asset does not exist')");
  py.push("    if ext in ('.glb','.gltf'): bpy.ops.import_scene.gltf(filepath=p)");
  py.push("    elif ext == '.fbx': bpy.ops.import_scene.fbx(filepath=p)");
  py.push("    elif ext == '.obj':");
  py.push("        if hasattr(bpy.ops.wm, 'obj_import'): bpy.ops.wm.obj_import(filepath=p)");
  py.push("        else: bpy.ops.import_scene.obj(filepath=p)");
  py.push("    bpy.ops.wm.save_as_mainfile(filepath=scene_file)");
  py.push("elif op == 'animate_turntable':");
  py.push("    obj=bpy.context.view_layer.objects.active");
  py.push("    if obj is None or obj.name.startswith('ReGen_'): obj=next((o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name != 'ReGen_Ground'), None)");
  py.push("    if obj is None: raise RuntimeError('Import a model before creating a turntable animation')");
  py.push("    scene=bpy.context.scene; scene.frame_start=1; scene.frame_end=frames");
  py.push("    obj.rotation_euler.z=0; obj.keyframe_insert(data_path='rotation_euler', index=2, frame=1)");
  py.push("    obj.rotation_euler.z=math.tau; obj.keyframe_insert(data_path='rotation_euler', index=2, frame=frames)");
  py.push("    if obj.animation_data and obj.animation_data.action:");
  py.push("        for fc in obj.animation_data.action.fcurves:");
  py.push("            for key in fc.keyframe_points: key.interpolation='LINEAR'");
  py.push("            if fc.data_path == 'rotation_euler' and fc.array_index == 2: fc.modifiers.new('CYCLES')");
  py.push("    bpy.ops.wm.save_as_mainfile(filepath=scene_file)");
  py.push("elif op == 'render_preview':");
  py.push("    p=safe_path(out); os.makedirs(os.path.dirname(p), exist_ok=True)");
  py.push("    if bpy.context.scene.camera is None: raise RuntimeError('Run setup_scene before rendering a preview')");
  py.push("    bpy.context.scene.render.image_settings.file_format='PNG'; bpy.context.scene.render.filepath=p; bpy.ops.render.render(write_still=True)");
  py.push("elif op == 'export_glb':");
  py.push("    p=safe_path(out); os.makedirs(os.path.dirname(p), exist_ok=True); bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=False)");
  py.push("print('REGEN_BLENDER_RESULT=' + op)");
  const script = py.join("\n");
  return { args: ["--background", "--python-expr", script], script, outputPath: outputPath ? path.resolve(projectRoot, outputPath) : null };
}

async function prepareSceneState(projectRoot) {
  const root = await realpath(projectRoot);
  const stateDir = path.join(root, ".regen");
  try {
    const stat = await lstat(stateDir);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Blender state directory must be a regular directory.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await mkdir(stateDir, { mode: 0o700 });
  }
  const canonical = await realpath(stateDir);
  if (!canonical.startsWith(root + path.sep)) throw new Error("Blender state directory escaped project root.");
}

async function prepareOutput(projectRoot, outputPath) {
  const root = await realpath(projectRoot);
  const relative = path.relative(root, outputPath);
  if (!relative.startsWith("builds" + path.sep)) throw new Error("Output escaped builds directory.");
  let current = root;
  for (const part of relative.split(path.sep).slice(0, -1)) {
    current = path.join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Output parents must be regular directories.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(current);
    }
  }
  try {
    const stat = await lstat(outputPath);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Output target must be a regular file.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  const parent = await realpath(path.dirname(outputPath));
  if (parent !== root && !parent.startsWith(root + path.sep)) throw new Error("Output escaped project root.");
}

export async function runBlenderTask({ projectRoot, operation, assetPath, outputPath, frames = 120, binary = process.env.REGEN_BLENDER_BIN || "blender", timeoutMs = MAX_TIMEOUT }) {
  const plan = buildBlenderPlan({ operation, projectRoot, assetPath, outputPath, frames });
  if (operation !== "version") await prepareSceneState(projectRoot);
  if (plan.outputPath) await prepareOutput(projectRoot, plan.outputPath);
  if (operation === "import_asset") {
    const p = path.resolve(projectRoot, assetPath);
    const stat = await lstat(p);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Imported asset must be a regular file.");
    const parent = await realpath(path.dirname(p));
    const root = await realpath(projectRoot);
    if (!parent.startsWith(root + path.sep)) throw new Error("Imported asset escaped project root.");
  }
  const started = Date.now();
  const child = spawn(binary, plan.args, { cwd: projectRoot, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", truncated = false;
  const append = (current, chunk) => {
    const next = current + chunk.toString("utf8");
    if (Buffer.byteLength(next, "utf8") > MAX_OUTPUT) { truncated = true; return next.slice(-MAX_OUTPUT); }
    return next;
  };
  child.stdout.on("data", chunk => { stdout = append(stdout, chunk); });
  child.stderr.on("data", chunk => { stderr = append(stderr, chunk); });
  let timer;
  const result = await new Promise((resolve, reject) => {
    timer = setTimeout(() => { child.kill("SIGTERM"); resolve({ code: null, signal: "TIMEOUT" }); }, Math.min(Math.max(timeoutMs, 1000), MAX_TIMEOUT));
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal }));
  }).finally(() => clearTimeout(timer));
  let success = result.code === 0;
  let artifact = plan.outputPath && success ? plan.outputPath : null;
  const stateFile = path.join(projectRoot, ".regen", "blender_scene.blend");
  if (success && operation !== "version") {
    try {
      const state = await lstat(stateFile);
      if (state.isSymbolicLink() || !state.isFile() || state.size < 1) throw new Error("Blender scene state file is missing or invalid.");
      if (!artifact) artifact = stateFile;
    } catch (error) {
      success = false;
      stderr += "\n" + error.message;
    }
  }
  if (success && plan.outputPath) {
    try {
      const output = await lstat(plan.outputPath);
      if (output.isSymbolicLink() || !output.isFile() || output.size < 1) throw new Error("Blender output artifact is missing or empty.");
    } catch (error) {
      success = false;
      stderr += "\n" + error.message;
      artifact = null;
    }
  }
  return { operation, executable: binary, exit_code: result.code, signal: result.signal, success, timed_out: result.signal === "TIMEOUT", output_truncated: truncated, stdout, stderr, duration_ms: Date.now() - started, artifact };
}
