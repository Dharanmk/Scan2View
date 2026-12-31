import { Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

function plainMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: "#9aa3ae", metalness: 0.1, roughness: 0.7 });
}

/** Parses a model that has already been downloaded. Loaders never fetch anything else. */
export async function loadModel(data: ArrayBuffer, mimeType: string): Promise<Object3D> {
  switch (mimeType) {
    case "model/stl": {
      const geometry = new STLLoader().parse(data);
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, plainMaterial());
      // STL files are Z-up by convention, while three.js is Y-up.
      mesh.rotation.x = -Math.PI / 2;
      return mesh;
    }
    case "model/obj": {
      const model = new OBJLoader().parse(new TextDecoder().decode(data));
      model.traverse((child) => {
        if (child instanceof Mesh) child.material = plainMaterial();
      });
      return model;
    }
    case "model/gltf-binary":
    case "model/gltf+json":
      return (await new GLTFLoader().parseAsync(data, "")).scene;
    default:
      throw new Error(`No model loader for ${mimeType}`);
  }
}
