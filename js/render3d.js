/* LUMEN KEEP — render3d.js: Three.js chase camera, same map & logic */
(function () {
  'use strict';

  const CELL = 2; // world units per tile

  const Render3D = {
    renderer: null, scene: null, camera: null,
    wallMeshes: [], crystalMeshes: [], specterMeshes: [],
    portalMesh: null, playerMesh: null, flareLight: null,
    container: null, disposed: false,

    init(container) {
      this.container = container;
      const map = window.LUMEN_MAP;

      this.renderer = new THREE.WebGLRenderer({ antialias: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setClearColor(0x05070f);
      container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x05070f, 0.055);

      this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100);

      // lights
      this.scene.add(new THREE.AmbientLight(0x223355, 0.6));
      const playerLight = new THREE.PointLight(0x00e5ff, 1.4, 14);
      this.playerLight = playerLight;
      this.scene.add(playerLight);
      this.flareLight = new THREE.PointLight(0xffe9a0, 0, 40);
      this.scene.add(this.flareLight);

      // floor
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x0a0f22, roughness: .9, metalness: .3 });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(map.w * CELL, map.h * CELL), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(map.w * CELL / 2, 0, map.h * CELL / 2);
      this.scene.add(floor);

      // walls (instanced for perf)
      const wallGeo = new THREE.BoxGeometry(CELL, CELL * 1.4, CELL);
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x0e1630, roughness: .4, metalness: .8, emissive: 0x003344, emissiveIntensity: .5 });
      let wallCount = 0;
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.isWall(x, y)) wallCount++;
      const inst = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
      const m = new THREE.Matrix4();
      let i = 0;
      for (let y = 0; y < map.h; y++) {
        for (let x = 0; x < map.w; x++) {
          if (!map.isWall(x, y)) continue;
          m.setPosition(x * CELL + CELL / 2, CELL * .7, y * CELL + CELL / 2);
          inst.setMatrixAt(i++, m);
        }
      }
      this.scene.add(inst);

      // neon edge strips on top of walls
      const stripGeo = new THREE.BoxGeometry(CELL * 1.02, 0.08, CELL * 1.02);
      const stripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
      const strips = new THREE.InstancedMesh(stripGeo, stripMat, wallCount);
      i = 0;
      for (let y = 0; y < map.h; y++) {
        for (let x = 0; x < map.w; x++) {
          if (!map.isWall(x, y)) continue;
          m.setPosition(x * CELL + CELL / 2, CELL * 1.4 + 0.04, y * CELL + CELL / 2);
          strips.setMatrixAt(i++, m);
        }
      }
      this.scene.add(strips);

      // player
      const pGeo = new THREE.BoxGeometry(0.6, 0.9, 0.6);
      const pMat = new THREE.MeshStandardMaterial({ color: 0x7af7ff, emissive: 0x00e5ff, emissiveIntensity: 1.2 });
      this.playerMesh = new THREE.Mesh(pGeo, pMat);
      this.scene.add(this.playerMesh);

      // crystals (recreated per game via state)
      this.crystalGroup = new THREE.Group();
      this.scene.add(this.crystalGroup);

      // portal
      const portalMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: .25 });
      this.portalMesh = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 12, 32), portalMat);
      this.portalMesh.position.y = 1;
      this.scene.add(this.portalMesh);

      // specters
      this.specterGroup = new THREE.Group();
      this.scene.add(this.specterGroup);

      this._resizeBound = () => this.resize();
      window.addEventListener('resize', this._resizeBound);
    },

    resize() {
      if (!this.renderer) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    },

    _syncObjects(state) {
      const map = window.LUMEN_MAP;
      const toWorld = (o) => ({ x: o.x * CELL + CELL / 2, z: o.y * CELL + CELL / 2 });

      // crystals
      while (this.crystalGroup.children.length < state.crystals.length) {
        const geo = new THREE.OctahedronGeometry(0.3);
        const mat = new THREE.MeshStandardMaterial({ color: 0xb48cff, emissive: 0x9d4dff, emissiveIntensity: 1.5 });
        const mesh = new THREE.Mesh(geo, mat);
        const light = new THREE.PointLight(0x9d4dff, .8, 5);
        mesh.add(light);
        this.crystalGroup.add(mesh);
      }
      state.crystals.forEach((c, idx) => {
        const mesh = this.crystalGroup.children[idx];
        const w = toWorld(c);
        mesh.position.set(w.x, 0.8, w.z);
        mesh.visible = !c.taken;
      });

      // portal
      const pw = toWorld(state.portal);
      this.portalMesh.position.set(pw.x, 1, pw.z);
      this.portalMesh.material.opacity = state.portal.active ? .9 : .18;
      this.portalMesh.material.color.setHex(state.portal.active ? 0x00ff88 : 0x0a5533);

      // specters
      while (this.specterGroup.children.length < state.specters.length) {
        const geo = new THREE.ConeGeometry(0.35, 1, 8);
        const mat = new THREE.MeshStandardMaterial({ color: 0xff2d6d, emissive: 0xff2d6d, emissiveIntensity: .8, transparent: true, opacity: .85 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.add(new THREE.PointLight(0xff2d6d, .6, 4));
        this.specterGroup.add(mesh);
      }
      state.specters.forEach((s, idx) => {
        const mesh = this.specterGroup.children[idx];
        const w = toWorld(s);
        mesh.position.set(w.x, 0.8 + Math.sin(state.time * 5 + s.x * 2) * .15, w.z);
        mesh.rotation.x = Math.PI; // cone pointing down = ghost
        mesh.material.color.setHex(s.stun > 0 ? 0x8fa5d0 : 0xff2d6d);
        mesh.material.emissive.setHex(s.stun > 0 ? 0x445577 : 0xff2d6d);
      });
    },

    // state: same shape as 2D; player.x/y in tile units
    draw(state, dt) {
      if (!this.renderer || this.disposed) return;
      this._syncObjects(state);

      const px = state.player.x * CELL + CELL / 2;
      const pz = state.player.y * CELL + CELL / 2;
      this.playerMesh.position.set(px, 0.55, pz);

      // player light follows
      this.playerLight.position.set(px, 2, pz);

      // flare flash
      if (state.flare.active) {
        this.flareLight.position.set(px, 3, pz);
        this.flareLight.intensity = Math.max(0, 4 - state.flare.t * 8);
      } else {
        this.flareLight.intensity = 0;
      }

      // chase camera: behind player based on facing
      const dir = state.player.dir || { x: 0, y: 1 };
      const camDist = 4.2, camHeight = 3.2;
      const tx = px - dir.x * camDist;
      const tz = pz - dir.y * camDist;
      // smooth follow
      this.camera.position.lerp(new THREE.Vector3(tx, camHeight, tz), Math.min(1, dt * 6));
      this.camera.lookAt(px, 0.8, pz);

      // portal spin
      this.portalMesh.rotation.y += dt * 2;
      this.portalMesh.rotation.x = Math.sin(state.time) * .3;

      this.renderer.render(this.scene, this.camera);
    },

    dispose() {
      this.disposed = true;
      window.removeEventListener('resize', this._resizeBound);
      if (this.renderer) {
        if (this.renderer.domElement && this.renderer.domElement.parentNode) {
          this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
        }
        this.renderer.dispose();
      }
      this.renderer = null; this.scene = null; this.camera = null;
      this.crystalGroup = null; this.specterGroup = null;
    }
  };

  window.LUMEN_RENDER3D = Render3D;
})();