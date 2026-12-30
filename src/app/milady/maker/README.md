# Milady Maker sources

The two originals confirmed by the artist are

- **Pockit Milady** — `public/models/human/pockit/milady.glb` (maid headband and plaid shorts).
- **Original Milady** — `../moviemaker/assets/models/Milady/model.fbx` (pleated skirt). The copy in `public/milady/maker/milady.fbx` preserves the original proportions and 62-bone rig. Keep the original head size. The enlarged-head WIP is excluded.

Paths are relative to the repository root. The maker scene lives in `public/milady/maker/milady.blend`. The maker loads `public/milady/maker/milady.glb`, which includes the fitted alien hat as a selectable mesh.

The short sleeves come from `../moviemaker/generation/modeltshirt.fbx`. The arms use the hand skin region of the character texture. Each wrist joins the forearm and hand with shared vertices. The maker draws the mouth directly onto the face texture.

## Maker downloads

GLB and VRM downloads use a copy of the repaired maker rig in its rest pose. Hair, hats and glasses are selected by the `trait` and `option` properties on their mesh roots. Only visible choices are exported.

The first column of the exported PNG holds the 1024 × 1024 character texture, including the selected shirt, skirt, skin, hair color, neck, face, eyes and mouth. Additional columns hold the selected accessory images. Materials share this atlas and use separate UV sets for normal, metallic/roughness and specular color maps where needed. Glass transparency stays on the original material.
