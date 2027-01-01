extends Node3D

var main_ref = null
var windmill_blades: Node3D = null
var mats := {}

func _process(delta: float):
	if windmill_blades != null and is_instance_valid(windmill_blades):
		windmill_blades.rotation.z += delta * 0.32

func build():
	_make_materials()
	_make_environment()
	_make_terrain()
	_make_roads_and_river()
	_make_garage()
	_make_village()
	_make_railway()
	_make_quarry()
	_make_orchard()
	_make_scenery()
	_make_region_labels()

func _make_materials():
	mats.ground = _mat(Color(0.25, 0.36, 0.20))
	mats.field = _mat(Color(0.43, 0.48, 0.24))
	mats.road = _mat(Color(0.39, 0.36, 0.29))
	mats.road_light = _mat(Color(0.55, 0.49, 0.37))
	mats.water = _mat(Color(0.10, 0.30, 0.42))
	mats.water.albedo_color = Color(0.10, 0.30, 0.42)
	mats.stone = _mat(Color(0.43, 0.44, 0.39))
	mats.dark_stone = _mat(Color(0.25, 0.28, 0.27))
	mats.wood = _mat(Color(0.35, 0.22, 0.12))
	mats.wood_light = _mat(Color(0.58, 0.39, 0.20))
	mats.roof = _mat(Color(0.42, 0.16, 0.11))
	mats.roof_dark = _mat(Color(0.20, 0.23, 0.22))
	mats.metal = _mat(Color(0.28, 0.34, 0.35))
	mats.rust = _mat(Color(0.40, 0.20, 0.12))
	mats.leaves = _mat(Color(0.16, 0.38, 0.16))
	mats.leaves_light = _mat(Color(0.30, 0.50, 0.18))
	mats.apple = _mat(Color(0.75, 0.12, 0.08))
	mats.trunk = _mat(Color(0.28, 0.18, 0.10))
	mats.white = _mat(Color(0.82, 0.82, 0.72))
	mats.yellow = _mat(Color(0.85, 0.62, 0.20))
	mats.black = _mat(Color(0.07, 0.09, 0.09))
	mats.water.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var water_color: Color = mats.water.albedo_color
	water_color.a = 0.78
	mats.water.albedo_color = water_color

func _mat(color: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.82
	return material

func _make_environment():
	var world_environment := WorldEnvironment.new()
	var environment := Environment.new()
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color(0.20, 0.40, 0.62)
	sky_material.sky_horizon_color = Color(0.72, 0.78, 0.72)
	sky_material.ground_bottom_color = Color(0.16, 0.20, 0.15)
	sky_material.ground_horizon_color = Color(0.58, 0.63, 0.52)
	sky.sky_material = sky_material
	environment.background_mode = Environment.BG_SKY
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.65
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.fog_enabled = true
	environment.fog_light_color = Color(0.62, 0.70, 0.68)
	environment.fog_density = 0.008
	world_environment.environment = environment
	add_child(world_environment)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -28, 0)
	sun.light_color = Color(1.0, 0.88, 0.68)
	sun.light_energy = 1.15
	sun.shadow_enabled = true
	add_child(sun)

func _make_terrain():
	box(self, Vector3(0, -1, 0), Vector3(360, 2, 360), mats.ground, true)
	# Broad fields give the rural districts different silhouettes.
	box(self, Vector3(-125, 0.015, 65), Vector3(70, 0.03, 85), mats.field)
	box(self, Vector3(125, 0.015, 65), Vector3(70, 0.03, 85), mats.field)
	box(self, Vector3(0, 0.015, -120), Vector3(250, 0.03, 45), mats.field)

func _make_roads_and_river():
	# Three north-south roads cross the river at three separate bridges.
	for x in [-90.0, 0.0, 90.0]:
		box(self, Vector3(x, 0.045, 0), Vector3(10, 0.09, 340), mats.road)
	# East-west connections provide direct routes and outer bypasses.
	for z in [-125.0, -85.0, 95.0, 125.0]:
		box(self, Vector3(0, 0.05, z), Vector3(340, 0.10, 9), mats.road)
	box(self, Vector3(-105, 0.05, 65), Vector3(9, 0.10, 60), mats.road_light)
	box(self, Vector3(100, 0.05, 65), Vector3(9, 0.10, 60), mats.road_light)
	# Water is visual; collision strips make the river a real obstacle except at bridges.
	box(self, Vector3(0, 0.10, 0), Vector3(300, 0.12, 22), mats.water)
	var intervals := [
		Vector2(-150, -100), Vector2(-80, -10),
		Vector2(10, 80), Vector2(100, 150)
	]
	for interval in intervals:
		var length: float = interval.y - interval.x
		collision_box(Vector3((interval.x + interval.y) * 0.5, 2, 0), Vector3(length, 4, 22))
	for x in [-90.0, 0.0, 90.0]:
		box(self, Vector3(x, 0.22, 0), Vector3(18, 0.44, 28), mats.wood_light)
		for side in [-1.0, 1.0]:
			box(self, Vector3(x + side * 8.4, 1.0, 0), Vector3(0.45, 1.4, 28), mats.wood)
			for z in [-12.0, -6.0, 0.0, 6.0, 12.0]:
				box(self, Vector3(x + side * 8.4, 1.25, z), Vector3(0.65, 1.8, 0.65), mats.wood_light)
	# Open ends of the river are intentional bypass routes around the map.
	collision_box(Vector3(-176, 2, 0), Vector3(8, 4, 360))
	collision_box(Vector3(176, 2, 0), Vector3(8, 4, 360))
	collision_box(Vector3(0, 2, -176), Vector3(360, 4, 8))
	collision_box(Vector3(0, 2, 176), Vector3(360, 4, 8))

func _make_garage():
	box(self, Vector3(0, 3, -153), Vector3(30, 6, 18), mats.metal, true)
	box(self, Vector3(0, 6.4, -153), Vector3(32, 1.0, 20), mats.roof_dark)
	box(self, Vector3(0, 2.5, -143.8), Vector3(22, 5, 0.5), mats.black)
	label_3d(self, "ГАРАЖ / СТАЛЬНОЙ РУБЕЖ", Vector3(0, 8.2, -142.8), 30, Color(0.95, 0.78, 0.35))
	box(self, Vector3(-22, 0.3, -140), Vector3(12, 0.6, 5), mats.road_light)
	box(self, Vector3(22, 0.3, -140), Vector3(12, 0.6, 5), mats.road_light)

func _make_village():
	# Explicit positions keep the village roads clear.
	var houses := [Vector3(-125, 0, -70), Vector3(-55, 0, -70), Vector3(-125, 0, -40), Vector3(-55, 0, -40), Vector3(-125, 0, -105), Vector3(-55, 0, -105)]
	for i in range(houses.size()):
		house(houses[i], 10.0 + (i % 2) * 2.0, 8.0, 9.0)
	# Windmill on the western edge of the village.
	cylinder(self, Vector3(-90, 6, -110), 4.5, 12, mats.stone, true)
	cylinder(self, Vector3(-90, 12.3, -110), 5.5, 1.0, mats.roof_dark)
	windmill_blades = Node3D.new()
	windmill_blades.position = Vector3(-90, 13, -104.5)
	add_child(windmill_blades)
	for i in range(4):
		var pivot := Node3D.new()
		pivot.rotation.z = i * PI * 0.5
		windmill_blades.add_child(pivot)
		box(pivot, Vector3(0, 5.5, 0), Vector3(1.0, 11, 0.45), mats.wood_light)
		box(pivot, Vector3(0, 10.5, 0), Vector3(3.0, 1.0, 0.5), mats.wood)
	label_3d(self, "ДЕРЕВНЯ · МЕЛЬНИЦА", Vector3(-90, 18, -110), 28, Color(0.95, 0.84, 0.55))

func _make_railway():
	# Rails and sleepers run through the freight junction.
	for z in [-86.2, -83.8]:
		box(self, Vector3(95, 0.16, z), Vector3(125, 0.18, 0.18), mats.metal)
	for x in range(35, 158, 5):
		box(self, Vector3(x, 0.10, -85), Vector3(0.45, 0.16, 5), mats.wood)
	box(self, Vector3(90, 0.5, -95), Vector3(45, 1.0, 5), mats.stone, true)
	for x in [60.0, 85.0, 110.0, 135.0]:
		freight_wagon(Vector3(x, 0, -85), mats.rust if x == 85.0 else mats.metal)
	label_3d(self, "ТОВАРНЫЙ РАЗЪЕЗД", Vector3(95, 8, -85), 28, Color(0.95, 0.84, 0.55))

func freight_wagon(position: Vector3, material: Material):
	box(self, position + Vector3(0, 2.0, 0), Vector3(17, 3.2, 5.5), material, true)
	box(self, position + Vector3(0, 3.8, 0), Vector3(17.5, 0.35, 6.0), mats.roof_dark)
	for x in [-5.5, 5.5]:
		for z in [-2.8, 2.8]:
			cylinder(self, position + Vector3(x, 0.75, z), 0.75, 0.35, mats.black, false, Vector3(PI * 0.5, 0, 0))

func _make_quarry():
	cylinder(self, Vector3(-105, 0.06, 95), 29, 0.12, mats.dark_stone)
	# Rock piles are kept to the edges, leaving a broad route through the quarry.
	var rocks := [Vector3(-137, 2, 75), Vector3(-132, 3, 105), Vector3(-115, 2.5, 125), Vector3(-78, 2, 120), Vector3(-70, 3, 78), Vector3(-105, 2, 60)]
	for i in range(rocks.size()):
		var radius := 4.0 + (i % 3)
		sphere(self, rocks[i], radius, mats.stone if i % 2 == 0 else mats.dark_stone, true)
	# A small quarry office and crane-like timber frame.
	box(self, Vector3(-140, 2.5, 125), Vector3(12, 5, 10), mats.wood, true)
	box(self, Vector3(-140, 5.5, 125), Vector3(14, 1, 12), mats.roof_dark)
	label_3d(self, "КАРЬЕР", Vector3(-105, 12, 95), 32, Color(0.95, 0.84, 0.55))

func _make_orchard():
	for row in range(4):
		for column in range(5):
			var p := Vector3(60 + column * 15, 0, 65 + row * 17)
			tree(p, 1.0 + ((row + column) % 2) * 0.18, true)
	label_3d(self, "ЯБЛОНЕВЫЙ САД", Vector3(105, 12, 100), 30, Color(0.95, 0.84, 0.55))

func tree(position: Vector3, scale_value: float = 1.0, apples: bool = false):
	cylinder(self, position + Vector3(0, 2.5 * scale_value, 0), 0.65 * scale_value, 5 * scale_value, mats.trunk, false)
	sphere(self, position + Vector3(0, 6.5 * scale_value, 0), 3.7 * scale_value, mats.leaves, false)
	sphere(self, position + Vector3(2.0 * scale_value, 6.0 * scale_value, 0), 2.4 * scale_value, mats.leaves_light, false)
	if apples:
		for offset in [Vector3(-1.5, 6.5, 2.8), Vector3(2.5, 7.0, 1.8), Vector3(0.5, 5.5, -3.0)]:
			sphere(self, position + offset * scale_value, 0.28 * scale_value, mats.apple, false)

func _make_scenery():
	var positions := [Vector3(-155, 0, -40), Vector3(-155, 0, 40), Vector3(-45, 0, 140), Vector3(45, 0, 140), Vector3(155, 0, 40), Vector3(155, 0, -40), Vector3(-40, 0, -120), Vector3(40, 0, -120), Vector3(-155, 0, 145), Vector3(155, 0, 145), Vector3(-40, 0, 45), Vector3(40, 0, -40)]
	for i in range(positions.size()):
		tree(positions[i], 0.8 + (i % 3) * 0.15, false)
	# Fence sections frame the fields without closing any route.
	for x in range(-150, 151, 15):
		if absi(x) < 20 or absi(x + 90) < 15 or absi(x - 90) < 15:
			continue
		box(self, Vector3(x, 1.0, 135), Vector3(0.25, 2, 0.25), mats.wood)
	for x in range(-150, 151, 15):
		box(self, Vector3(x + 7.5, 1.2, 135), Vector3(15, 0.18, 0.18), mats.wood_light)

func _make_region_labels():
	label_3d(self, "СЕВЕРНЫЙ ОБХОД", Vector3(0, 5, 160), 24, Color(0.75, 0.85, 0.70))
	label_3d(self, "ЮЖНЫЙ ОБХОД", Vector3(0, 5, -160), 24, Color(0.75, 0.85, 0.70))

func house(position: Vector3, width: float, depth: float, height: float):
	box(self, position + Vector3(0, height * 0.5, 0), Vector3(width, height, depth), mats.white, true)
	var roof := PrismMesh.new()
	roof.size = Vector3(width + 1.5, 4.0, depth + 1.5)
	var roof_instance := MeshInstance3D.new()
	roof_instance.mesh = roof
	roof_instance.material_override = mats.roof
	roof_instance.position = position + Vector3(0, height + 2.0, 0)
	add_child(roof_instance)
	box(self, position + Vector3(0, 1.6, depth * 0.5 + 0.03), Vector3(2.2, 3.2, 0.15), mats.wood)
	for x in [-width * 0.28, width * 0.28]:
		box(self, position + Vector3(x, height * 0.62, depth * 0.5 + 0.04), Vector3(1.5, 1.5, 0.12), mats.metal)

func box(parent: Node3D, position: Vector3, size: Vector3, material: Material, collide: bool = false, rotation_value: Vector3 = Vector3.ZERO) -> Node3D:
	var mesh_instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh_instance.mesh = mesh
	mesh_instance.material_override = material
	if collide:
		var body := StaticBody3D.new()
		body.position = position
		body.rotation = rotation_value
		body.collision_layer = 1
		body.collision_mask = 0
		parent.add_child(body)
		body.add_child(mesh_instance)
		var shape := CollisionShape3D.new()
		var box_shape := BoxShape3D.new()
		box_shape.size = size
		shape.shape = box_shape
		body.add_child(shape)
		return body
	mesh_instance.position = position
	mesh_instance.rotation = rotation_value
	parent.add_child(mesh_instance)
	return mesh_instance

func collision_box(position: Vector3, size: Vector3):
	var body := StaticBody3D.new()
	body.position = position
	body.collision_layer = 1
	body.collision_mask = 0
	add_child(body)
	var shape := CollisionShape3D.new()
	var box_shape := BoxShape3D.new()
	box_shape.size = size
	shape.shape = box_shape
	body.add_child(shape)

func cylinder(parent: Node3D, position: Vector3, radius: float, height_value: float, material: Material, collide: bool = false, rotation_value: Vector3 = Vector3.ZERO):
	var mesh_instance := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = height_value
	mesh.radial_segments = 16
	mesh_instance.mesh = mesh
	mesh_instance.material_override = material
	if collide:
		var body := StaticBody3D.new()
		body.position = position
		body.rotation = rotation_value
		body.collision_layer = 1
		body.collision_mask = 0
		parent.add_child(body)
		body.add_child(mesh_instance)
		var shape := CollisionShape3D.new()
		var cylinder_shape := CylinderShape3D.new()
		cylinder_shape.radius = radius
		cylinder_shape.height = height_value
		shape.shape = cylinder_shape
		body.add_child(shape)
		return body
	mesh_instance.position = position
	mesh_instance.rotation = rotation_value
	parent.add_child(mesh_instance)
	return mesh_instance

func sphere(parent: Node3D, position: Vector3, radius: float, material: Material, collide: bool = false):
	var mesh_instance := MeshInstance3D.new()
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	mesh.radial_segments = 12
	mesh.rings = 6
	mesh_instance.mesh = mesh
	mesh_instance.material_override = material
	if collide:
		var body := StaticBody3D.new()
		body.position = position
		body.collision_layer = 1
		body.collision_mask = 0
		parent.add_child(body)
		body.add_child(mesh_instance)
		var shape := CollisionShape3D.new()
		var sphere_shape := SphereShape3D.new()
		sphere_shape.radius = radius
		shape.shape = sphere_shape
		body.add_child(shape)
		return body
	mesh_instance.position = position
	parent.add_child(mesh_instance)
	return mesh_instance

func label_3d(parent: Node3D, text: String, position: Vector3, font_size: int = 28, color: Color = Color.WHITE):
	var label := Label3D.new()
	label.text = text
	label.position = position
	label.font_size = font_size
	label.pixel_size = 0.01
	label.modulate = color
	label.outline_size = 4
	label.outline_modulate = Color(0.04, 0.06, 0.06)
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.no_depth_test = true
	parent.add_child(label)
	return label
