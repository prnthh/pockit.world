import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
const $ = (id) => document.getElementById(id);
let model, renderer, controls, camera, scene, box;
const settingsWindow = window.frameElement?.id === "milady-editor" ? window.parent : window;
const layers = ["shirt", "skirt", "race", "hair_color", "neck", "face", "eye_color"];
const defaults = {
  hair: "original", hat: "alien_hat", glasses: "none", shirt: "Super_Lover",
  skirt: "1", race: "pale", hair_color: "slate", eye_color: "brown",
  neck: "none", face: "none", mouth: "3",
};
const labels = {
  race: "Skin", hair: "Hairstyle", hair_color: "Hair color", eye_color: "Eye color",
  mouth: "Mouth", face: "Face", neck: "Neck", shirt: "Top", skirt: "Skirt",
  hat: "Hat", glasses: "Glasses",
};
const textures = {
  shirt: ["Active_Dissident", "Bear", "Black_Blazer", "Blue_Ribbon", "Cactus", "Football", "Goth_Harajuku", "Green_Blazer", "Heihei", "Hikki_Condition", "Im_Cute_Im_Punk", "MWO", "Maf_Creeper", "Maf_Rothko", "Meline_Teddy", "Mouse", "Skull_Sweater", "Special_People", "Super_Lover", "Sweater_And_Tie"],
  skirt: ["1", "2", "3", "4", "5", "6", "7", "8"],
  race: ["alien", "black", "clay", "pale", "pink", "tan"],
  hair_color: ["blonde", "blue", "brown", "dark", "green", "orange", "pink", "slate"],
  neck: ["castle_neck_tattoo", "cherry_necklace", "coral_cross_necklace", "ethereum_necklace", "evil_eye_necklace", "fliphone_lanyard", "girl_necklace", "lean_neck_tattoo", "milady_beads", "pearl_necklace", "smiley_bead_necklace", "spider_neck_tattoo"],
  face: ["black_hearts_tattoo", "blush", "cheek_blush", "crescent_tattoo", "gucci_cone_tattoo", "milady_pilled_tattoo", "nose_blush", "teardrops_tattoo", "temple_cross_tattoo", "tyson_tribal_tattoo"],
  eye_color: ["alien", "aqua", "blue", "brown", "gold", "green", "grey", "leaf", "lilac"],
  mouth: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
};
const props = { hair: [], hat: [], glasses: [] };
const images = new Map();
const atlas = document.createElement("canvas");
atlas.width = atlas.height = 1024;
const ctx = atlas.getContext("2d");
function makeTexture(image) {
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return texture;
}
const skin = makeTexture(atlas);

let ready = false;
function syncSettingsURL() {
  if (!ready) return;
  const { location, history } = settingsWindow;
  const url = new URL(location.href);
  for (const key of ["name", ...Object.keys(labels)])
    url.searchParams.set(key, $(key).value);
  url.searchParams.set("animation", selectedAnimation || "tpose");
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}
function updateAppearance() {
  for (const [kind, objects] of Object.entries(props))
    for (const obj of objects) obj.visible = obj.userData.option === $(kind).value;
  ctx.clearRect(0, 0, 1024, 1024);
  for (const kind of layers) {
    const value = $(kind).value;
    if (value !== "none") ctx.drawImage(images.get(kind + "_" + value), 0, 0);
  }
  const mouth = $("mouth").value;
  const sprite = images.get("mouth_" + mouth);
  // Keep the smile centered on the face UVs as it scales.
  if (mouth === "3") ctx.drawImage(sprite, 222, 277, 112, 45);
  else ctx.drawImage(sprite, 203, 273);
  skin.needsUpdate = true;
  $("caption").textContent = $("name").value.trim() || "Pockit Milady";
  syncSettingsURL();
}
function restore(params) {
  $("name").value = (params.get("name") || "").slice(0, 48);
  for (const key of Object.keys(labels)) {
    $(key).value = params.get(key) || defaults[key];
    if (!$(key).value) $(key).value = defaults[key];
  }
  const animation = params.get("animation");
  selectAnimation(clips.some(c => c.name === animation) ? animation : "");
  updateAppearance();
}
function setupTraits() {
  model.traverse(o => {
    if (o.userData.trait) props[o.userData.trait].push(o);
    if (!o.isMesh) return;
    o.frustumCulled = false;
    for (const mat of [].concat(o.material)) {
      if (mat.name === "Milady skin") mat.map = skin;
    }
  });
  for (const [key, title] of Object.entries(labels)) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.htmlFor = key;
    label.textContent = title + ":";
    const select = document.createElement("select");
    select.id = key;
    const options = textures[key] || props[key].map(o => o.userData.option);
    if (props[key] || defaults[key] === "none") select.add(new Option("None", "none"));
    for (const value of options) {
      const text = value.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
      select.add(new Option(text, value));
    }
    select.onchange = updateAppearance;
    field.append(label, select);
    $("traits").append(field);
  }
  $("name").oninput = updateAppearance;
  $("reset").onclick = () => restore(new URLSearchParams());
  $("random").onclick = () => {
    for (const key of Object.keys(labels))
      $(key).selectedIndex = Math.floor(Math.random() * $(key).length);
    updateAppearance();
  };
  settingsWindow.addEventListener("popstate", () => restore(new URLSearchParams(settingsWindow.location.search)));
}
let mixer,
  activeAction,
  clips = [],
  restModel,
  lastFrame = 0;
let selectedAnimation = "";
function animationButton(name, label, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bevel";
  button.dataset.animation = name;
  button.textContent = label;
  button.disabled = disabled;
  button.setAttribute("aria-pressed", String(name === selectedAnimation));
  button.onclick = () => selectAnimation(name);
  return button;
}
function selectAnimation(name) {
  selectedAnimation = name;
  for (const button of $("animation").children)
    button.setAttribute("aria-pressed", String(button.dataset.animation === name));
  playAnimation();
  syncSettingsURL();
}
function playAnimation() {
  if (!mixer) return;
  const clip = clips.find((c) => c.name === selectedAnimation);
  const nextAction = clip ? mixer.clipAction(clip) : null;
  if (nextAction === activeAction) return;
  activeAction?.fadeOut(0.25);
  nextAction?.reset().setEffectiveWeight(1).fadeIn(0.25).play();
  activeAction = nextAction;
}
function animationFromFBX(source, name) {
  const clip = source.animations[0]?.clone();
  if (!clip) throw new Error("No animation in " + name);
  const hips = restModel.getObjectByName("mixamorigHips");
  const sourceHips = source.getObjectByName("mixamorigHips");
  const motion = clip.tracks.find(track => track.name === "mixamorigHips.position");
  clip.tracks = clip.tracks.filter(track =>
    track.name.endsWith(".quaternion") && restModel.getObjectByName(track.name.split(".")[0]));
  if (!clip.tracks.length || !hips || !sourceHips || !sourceHips.position.y || !motion)
    throw new Error("Incompatible animation " + name);

  // Transfer hip movement relative to each rig's standing height. Keep all
  // other bone offsets from Milady so the longer FBX limbs don't stretch her.
  const scale = hips.position.y / sourceHips.position.y;
  // The soles sit about 1 cm below the source rig’s scaled contact plane.
  const origin = hips.position.clone();
  origin.y += 0.01;
  const point = new THREE.Vector3();
  for (let i = 0; i < motion.values.length; i += 3) {
    point.fromArray(motion.values, i).sub(sourceHips.position)
      .multiplyScalar(scale).add(origin).toArray(motion.values, i);
  }
  clip.tracks.push(motion);
  clip.name = name;
  return clip;
}
async function setupPreview(embeddedClips) {
  mixer = new THREE.AnimationMixer(model);
  activeAction = null;
  clips = [...embeddedClips];
  restModel = cloneRig(model);

  selectedAnimation = "";
  const picker = $("animation");
  picker.replaceChildren(animationButton("", "Rest pose", true));
  for (const clip of clips)
    picker.append(animationButton(clip.name, clip.name === "idle" ? "Idle" : clip.name === "walk" ? "Walk" : clip.name === "run" ? "Run" : clip.name));
  const sources = [
    ["idle", "Idle", "Idle.fbx"],
    ["walk", "Walk", "Walk.fbx"],
    ["run", "Run", "Running.fbx"],
    ["seatedIdle", "Seated idle", "Seated Idle.fbx"],
    ["crossJumpsRotation", "Cross jumps rotation", "Cross Jumps Rotation.fbx"],
    ["idleCrouching", "Idle crouching", "Idle Crouching.fbx"],
    ["crouchScoped", "Crouch scoped", "Crouch Scoped.fbx"],
    ["throw", "Throw", "Throw.fbx"],
  ];
  const loaded = await Promise.allSettled(
    sources.map(async ([name, label, file]) => ({
      clip: animationFromFBX(
        await new FBXLoader().loadAsync(
          "/remilio/animation/" + encodeURIComponent(file),
        ),
        name,
      ),
      label,
    })),
  );
  const failures = [];
  for (let i = 0; i < loaded.length; i++) {
    const result = loaded[i];
    if (result.status === "fulfilled") {
      clips.push(result.value.clip);
      picker.append(
        animationButton(result.value.clip.name, result.value.label),
      );
    } else {
      console.error(result.reason);
      failures.push(sources[i][1]);
    }
  }
  picker.firstElementChild.disabled = false;
  return failures;
}

function updatePreview(now) {
  const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
  lastFrame = now;
  mixer?.update(delta);
}

function status(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function frame() {
  if (!box) return;
  const size = box.getSize(new THREE.Vector3()),
    target = box.getCenter(new THREE.Vector3());
  const height = size.y * 1.16;
  const width = size.x * 1.15;
  const d =
    Math.max(height, width / camera.aspect) /
    (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3(0, 0, d));
  controls.minDistance = size.y * 0.28;
  controls.maxDistance = size.y * 5;
  controls.update();
}

async function load(url) {
  try {
    const loader = new THREE.ImageLoader();
    const files = Object.entries(textures).flatMap(([key, values]) =>
      values.map(value => key + "_" + value));
    const [gltf] = await Promise.all([
      new GLTFLoader().loadAsync(url),
      ...files.map(async file => images.set(file, await loader.loadAsync("./textures/" + file + ".png"))),
    ]);
    model = gltf.scene;
    setupTraits();
    scene.add(model);
    const failures = await setupPreview(gltf.animations);
    restore(new URLSearchParams(settingsWindow.location.search));
    box = new THREE.Box3().setFromObject(model.getObjectByName("Body"), true);
    box.max.y += 0.22;
    frame();
    ready = true;
    for (const id of ["random", "save", "saveGlb", "saveVrm", "reset"])
      $(id).disabled = false;
    status(failures.length ? "Animation unavailable: " + failures.join(", ") : "Ready", !!failures.length);
  } catch (error) {
    console.error(error);
    status("Could not load Milady. Reload to retry.", true);
  } finally {
    $("loading").hidden = true;
  }
}
$("save").onclick = () => {
  renderer.render(scene, camera);
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1500;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#8d9d91";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#ffffff25";
  for (let x = 24; x < 1200; x += 16)
    for (let y = 24; y < 1500; y += 16) ctx.fillRect(x, y, 3, 3);
  ctx.strokeStyle = "#fff8";
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 1148, 1448);
  const src = renderer.domElement;
  const scale = Math.min(1120 / src.width, 1300 / src.height);
  ctx.drawImage(
    src,
    (1200 - src.width * scale) / 2,
    (1440 - src.height * scale) / 2,
    src.width * scale,
    src.height * scale,
  );
  ctx.fillStyle = "#fffbed";
  ctx.font = "italic 38px Arial";
  ctx.fillText($("caption").textContent, 55, 1420, 1090);
  c.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename() + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, "image/png");
};

function filename() {
  return (
    $("name")
      .value.trim()
      .replace(/[^a-z0-9_-]+/gi, "-") || "pockit-milady"
  );
}
function downloadBinary(bytes, ext, basename) {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "model/gltf-binary" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = basename + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function unpackGLB(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67)
    throw new Error("Exporter did not return a GLB.");
  const size = view.getUint32(12, true);
  return {
    json: JSON.parse(
      new TextDecoder().decode(new Uint8Array(buffer, 20, size)),
    ),
    tail: new Uint8Array(buffer, 20 + size),
  };
}
function repackGLB(json, tail) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const length = (text.length + 3) & ~3;
  const result = new ArrayBuffer(20 + length + tail.length);
  const view = new DataView(result);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, result.byteLength, true);
  view.setUint32(12, length, true);
  view.setUint32(16, 0x4e4f534a, true);
  const bytes = new Uint8Array(result);
  bytes.fill(32, 20, 20 + length);
  bytes.set(text, 20);
  bytes.set(tail, 20 + length);
  return result;
}
function addVRM(json, name) {
  const nodes = json.nodes || [];
  const byName = new Map(
    nodes.map((n, i) => [
      (n.name || "").replace(/[^a-z0-9]/gi, "").toLowerCase(),
      i,
    ]),
  );
  const names = {
    hips: "Hips",
    spine: "Spine",
    chest: "Spine1",
    upperChest: "Spine2",
    neck: "Neck",
    head: "Head",
  };
  for (const side of ["left", "right"]) {
    const s = side[0].toUpperCase() + side.slice(1);
    Object.assign(names, {
      [side + "Shoulder"]: s + "Shoulder",
      [side + "UpperArm"]: s + "Arm",
      [side + "LowerArm"]: s + "ForeArm",
      [side + "Hand"]: s + "Hand",
      [side + "UpperLeg"]: s + "UpLeg",
      [side + "LowerLeg"]: s + "Leg",
      [side + "Foot"]: s + "Foot",
      [side + "Toes"]: s + "ToeBase",
    });
    for (const finger of ["Thumb", "Index", "Middle", "Ring", "Little"]) {
      const mixamo = finger === "Little" ? "Pinky" : finger;
      const segments =
        finger === "Thumb"
          ? ["Metacarpal", "Proximal", "Distal"]
          : ["Proximal", "Intermediate", "Distal"];
      segments.forEach(
        (segment, i) =>
          (names[side + finger + segment] =
            s + "Hand" + mixamo + (i + 1)),
      );
    }
  }
  const humanBones = {};
  for (const [name, bone] of Object.entries(names)) {
    const index = byName.get(("mixamorig" + bone).toLowerCase());
    if (index !== undefined) humanBones[name] = { node: index };
  }
  const required = [
    "hips",
    "spine",
    "head",
    "leftUpperArm",
    "leftLowerArm",
    "leftHand",
    "rightUpperArm",
    "rightLowerArm",
    "rightHand",
    "leftUpperLeg",
    "leftLowerLeg",
    "leftFoot",
    "rightUpperLeg",
    "rightLowerLeg",
    "rightFoot",
  ];
  const missing = required.filter((n) => !humanBones[n]);
  if (missing.length)
    throw new Error("Missing VRM bones: " + missing.join(", "));
  json.extensionsUsed = [
    ...new Set([...(json.extensionsUsed || []), "VRMC_vrm"]),
  ];
  json.extensions = {
    ...json.extensions,
    VRMC_vrm: {
      specVersion: "1.0",
      meta: {
        name,
        version: "1.0",
        authors: ["prnth"],
        licenseUrl: "https://vrm.dev/licenses/1.0/",
        otherLicenseUrl: "https://viralpubliclicense.org/",
        copyrightInformation: "Licensed under the Viral Public License (VPL).",
        avatarPermission: "everyone",
        commercialUsage: "corporation",
        allowExcessivelyViolentUsage: true,
        allowExcessivelySexualUsage: true,
        allowPoliticalOrReligiousUsage: true,
        allowAntisocialOrHateUsage: true,
        allowRedistribution: true,
        modification: "allowModificationRedistribution",
        creditNotation: "unnecessary",
      },
      humanoid: { humanBones },
    },
  };
  delete json.animations;
}
// Each selected mesh keeps its skinning, glass transparency and material factors.
// Pack all sampled images into one PNG. Auxiliary maps use their own UV sets.
function bakeTextures(avatar) {
  const slots = ["map", "normalMap", "metalnessMap", "roughnessMap", "specularColorMap"];
  const images = new Set([atlas]);
  const meshes = [];
  avatar.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    meshes.push(mesh);
    for (const slot of slots) {
      const texture = mesh.material[slot];
      if (texture) images.add(texture.image);
    }
  });

  const tile = atlas.width;
  const rows = images.size > 4 ? 2 : 1;
  const columns = 1 + Math.ceil((images.size - 1) / rows);
  const canvas = document.createElement("canvas");
  canvas.width = columns * tile;
  canvas.height = rows * tile;
  const paint = canvas.getContext("2d");
  const regions = new Map();
  // Some body UVs wrap above the top edge. Repeat the skin vertically.
  for (let y = 0; y < rows; y++) paint.drawImage(atlas, 0, y * tile);
  regions.set(atlas, { x: 0, y: 0, size: tile });
  let index = 0;
  for (const image of images) {
    if (image === atlas) continue;
    // The glasses logo extends slightly past the UV seam. Pad with wrapped pixels.
    const pad = 20;
    const size = tile - pad * 2;
    const x = (1 + Math.floor(index / rows)) * tile + pad;
    const y = (index % rows) * tile + pad;
    index++;
    paint.save();
    paint.beginPath();
    paint.rect(x - pad, y - pad, tile, tile);
    paint.clip();
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        paint.drawImage(image, x + dx * size, y + dy * size, size, size);
    paint.restore();
    regions.set(image, { x, y, size });
  }

  const packed = makeTexture(canvas);
  packed.name = "Milady";
  packed.wrapT = THREE.RepeatWrapping;
  const channels = [packed];
  const materials = new Map();
  for (const mesh of meshes) {
    if (!mesh.material.map) continue;
    const source = mesh.material;
    const geometry = mesh.geometry.clone();
    const originalUV = mesh.geometry.getAttribute("uv");
    const material = materials.get(source) || source.clone();
    materials.set(source, material);
    const used = new Map();
    for (const slot of slots) {
      const image = source[slot]?.image;
      if (!image) continue;
      if (!used.has(image)) {
        const channel = used.size;
        const { x, y, size } = regions.get(image);
        const uv = originalUV.clone();
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, (x + originalUV.getX(i) * size) / canvas.width,
            (y + originalUV.getY(i) * size) / canvas.height);
        geometry.setAttribute(channel ? "uv" + channel : "uv", uv);
        if (!channels[channel]) {
          channels[channel] = packed.clone();
          channels[channel].channel = channel;
        }
        used.set(image, channels[channel]);
      }
      material[slot] = used.get(image);
    }
    mesh.geometry = geometry;
    mesh.material = material;
  }
}

async function exportCharacter(format) {
  // Snapshot the selections on a separate rig so animation and later edits
  // cannot alter the file while the exporter encodes the PNG.
  const name = $("name").value.trim() || "Pockit Milady";
  const avatar = cloneRig(restModel);
  avatar.traverse(object => {
    const { trait, option } = object.userData;
    if (trait) object.visible = option === $(trait).value;
  });
  bakeTextures(avatar);
  avatar.updateMatrixWorld(true);
  const animations = format === "glb"
    ? clips.filter(clip => ["idle", "walk", "run"].includes(clip.name))
    : [];
  const bytes = await new GLTFExporter().parseAsync(avatar, {
    binary: true, onlyVisible: true, trs: true, animations,
  });
  const { json, tail } = unpackGLB(bytes);
  // Three creates a texture entry per UV channel. glTF stores texCoord
  // on the material binding, so the identical samplers can share one entry.
  if (json.images.length === 1 && json.textures.length > 1) {
    for (const material of json.materials) {
      for (const binding of [
        material.pbrMetallicRoughness.baseColorTexture,
        material.pbrMetallicRoughness.metallicRoughnessTexture,
        material.normalTexture,
        material.extensions?.KHR_materials_specular?.specularColorTexture,
      ]) {
        if (binding) binding.index = 0;
      }
    }
    json.textures.length = 1;
    json.samplers.length = 1;
  }
  if (format === "vrm") addVRM(json, name);
  return repackGLB(json, tail);
}
let exporting = false;
async function saveModel(format) {
  if (exporting) return;
  exporting = true;
  for (const id of ["saveGlb", "saveVrm"]) $(id).disabled = true;
  status("Preparing " + format.toUpperCase() + "…");
  try {
    const basename = filename();
    const bytes = await exportCharacter(format);
    downloadBinary(bytes, format, basename);
    status(format.toUpperCase() + " saved");
  } catch (e) {
    console.error(e);
    status(e.message || "Could not export this character.", true);
  } finally {
    exporting = false;
    for (const id of ["saveGlb", "saveVrm"]) $(id).disabled = false;
  }
}
$("saveGlb").onclick = () => saveModel("glb");
$("saveVrm").onclick = () => saveModel("vrm");

try {
  renderer = new THREE.WebGLRenderer({
    canvas: $("canvas"),
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  scene.add(new THREE.HemisphereLight(0xfff7ee, 0x857884, 2.4));
  const key = new THREE.DirectionalLight(0xfff5e7, 2.7);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd9e9ff, 1.1);
  fill.position.set(4, 2, -3);
  scene.add(fill);
  new ResizeObserver(() => {
    const r = $("canvas").getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    frame();
  }).observe($("card"));
  renderer.setAnimationLoop((now) => {
    updatePreview(now);
    controls.update();
    renderer.render(scene, camera);
  });
  load("./milady.glb");
} catch (e) {
  console.error(e);
  $("loading").hidden = true;
  status(
    "The 3D preview needs WebGL. Please try a browser with hardware acceleration enabled.",
    true,
  );
}
