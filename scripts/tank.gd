extends CharacterBody3D

var main_ref = null
var tank_type := "t34"
var team := "enemy"
var display_name := "Танк"
var objective_id := ""
var training_target := false
var ai_enabled := true
var dead := false
var spotted := false
var max_health := 100.0
var health := 100.0
var speed := 10.0
var damage := 45.0
var reload_time := 4.0
var reload_remaining := 0.0
var home_position := Vector3.ZERO
var has_order := false
var order_position := Vector3.ZERO
var phase := 0.0

var turret: Node3D = null
var barrel_pivot: Node3D = null
var muzzle: Node3D = null
var name_label: Label3D = null
var hull_material: StandardMaterial3D = null

func setup(main_reference, kind: String, tank_team: String, spawn_position: Vector3, type_id: String = "t34", objective: String = "", dummy: bool = false):
	main_ref = main_reference
	team = tank_team
	tank_type = type_id
	display_name = kind
	objective_id = objective
	training_target = dummy
	position = spawn_position
	home_position = spawn_position
	phase = randf() * TAU
	spotted = team != "enemy"
	match type_id:
		"kv":
			max_health = 180.0
			speed = 8.0
			damage = 68.0
			reload_time = 4.8
		"panther":
			max_health = 110.0
			speed = 14.0
			damage = 52.0
			reload_time = 3.2
		_:
			max_health = 140.0
			speed = 11.0
			damage = 56.0
			reload_time = 3.8
	if team == "enemy":
		max_health = 72.0 if not dummy else 45.0
		speed = 7.0
		damage = 13.0
		reload_time = 4.6
	elif team == "ally":
		max_health = 135.0
		speed = 10.0
		damage = 30.0
		reload_time = 4.0
	health = max_health

func _ready():
	collision_layer = 2
	collision_mask = 3
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	add_to_group("tanks")
	_build_tank()

func _build_tank():
	var track_material := _material(Color(0.075, 0.09, 0.085))
	var metal_material := _material(Color(0.30, 0.36, 0.36))
	if team == "player":
		hull_material = _material(Color(0.25, 0.43, 0.52))
	elif team == "ally":
		hull_material = _material(Color(0.28, 0.48, 0.30))
	elif training_target:
		hull_material = _material(Color(0.72, 0.43, 0.16))
	else:
		hull_material = _material(Color(0.48, 0.22, 0.16))
	_box(self, Vector3(0, 0, 0), Vector3(4.2, 1.4, 6.2), hull_material)
	_box(self, Vector3(-2.15, -0.43, 0), Vector3(0.72, 0.72, 6.6), track_material)
	_box(self, Vector3(2.15, -0.43, 0), Vector3(0.72, 0.72, 6.6), track_material)
	_box(self, Vector3(0, 0.55, -2.7), Vector3(3.7, 0.65, 1.2), metal_material)
	# A small original insignia makes the player's vehicle readable at distance.
	if team == "player":
		_box(self, Vector3(0, 0.25, -3.13), Vector3(1.1, 0.5, 0.08), _material(Color(0.85, 0.67, 0.25)))
	var shape := CollisionShape3D.new()
	var box_shape := BoxShape3D.new()
	box_shape.size = Vector3(4.8, 2.0, 6.8)
	shape.shape = box_shape
	add_child(shape)
	turret = Node3D.new()
	turret.position = Vector3(0, 1.0, 0)
	add_child(turret)
	_cylinder(turret, Vector3(0, 0.45, 0), 1.65, 0.9, hull_material)
	_box(turret, Vector3(0, 0.95, 0.25), Vector3(1.0, 0.35, 1.2), metal_material)
	barrel_pivot = Node3D.new()
	barrel_pivot.position = Vector3(0, 0.65, -0.8)
	turret.add_child(barrel_pivot)
	_box(barrel_pivot, Vector3(0, 0, -2.55), Vector3(0.36, 0.36, 5.1), metal_material)
	_box(barrel_pivot, Vector3(0, 0, -5.05), Vector3(0.55, 0.55, 0.65), track_material)
	muzzle = Node3D.new()
	muzzle.position = Vector3(0, 0, -5.45)
	barrel_pivot.add_child(muzzle)
	name_label = Label3D.new()
	name_label.text = display_name
	name_label.position = Vector3(0, 3.0, 0)
	name_label.font_size = 20
	name_label.pixel_size = 0.01
	name_label.modulate = Color(0.90, 0.95, 0.82) if team != "enemy" else Color(1.0, 0.55, 0.42)
	name_label.outline_size = 3
	name_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	name_label.visible = spotted
	add_child(name_label)

func _material(color: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.72
	material.metallic = 0.18
	return material

func _box(parent: Node3D, position_value: Vector3, size: Vector3, material: Material):
	var instance := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	instance.mesh = mesh
	instance.material_override = material
	instance.position = position_value
	parent.add_child(instance)
	return instance

func _cylinder(parent: Node3D, position_value: Vector3, radius: float, height_value: float, material: Material):
	var instance := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius * 0.92
	mesh.height = height_value
	mesh.radial_segments = 16
	instance.mesh = mesh
	instance.material_override = material
	instance.position = position_value
	parent.add_child(instance)
	return instance

func _physics_process(delta: float):
	if main_ref == null or dead:
		return
	reload_remaining = maxf(0.0, reload_remaining - delta)
	if main_ref.state != "playing" or main_ref.map_open:
		velocity = Vector3.ZERO
		return
	if team == "player":
		_player_drive(delta)
	elif ai_enabled and not training_target:
		_ai_drive(delta)
	else:
		velocity = velocity.move_toward(Vector3.ZERO, 12.0 * delta)
		move_and_slide()

func _player_drive(delta):
	var input_x := 0.0
	var input_y := 0.0
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		input_x -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		input_x += 1.0
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		input_y -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		input_y += 1.0
	var local_direction := Vector3(input_x, 0, input_y)
	if local_direction.length_squared() > 1.0:
		local_direction = local_direction.normalized()
	var world_direction := (transform.basis * local_direction).normalized()
	var desired := world_direction * speed
	var acceleration := 11.0 if local_direction.length_squared() > 0.01 else 4.5
	velocity = velocity.move_toward(desired, acceleration * delta)
	if world_direction.length_squared() > 0.01:
		var desired_yaw := atan2(-world_direction.x, -world_direction.z)
		rotation.y = lerp_angle(rotation.y, desired_yaw, clampf(delta * 3.5, 0.0, 1.0))
	move_and_slide()
	global_position.x = clampf(global_position.x, -172.0, 172.0)
	global_position.z = clampf(global_position.z, -172.0, 172.0)

func _ai_drive(delta):
	var target = main_ref.find_target(self)
	var destination := home_position
	if has_order:
		destination = order_position
		if global_position.distance_to(destination) < 4.0:
			has_order = false
	elif team == "ally" and main_ref.player != null and is_instance_valid(main_ref.player):
		destination = main_ref.player.global_position + Vector3(8, 0, 8)
	elif target != null and is_instance_valid(target) and global_position.distance_to(target.global_position) < 95.0:
		destination = target.global_position
	else:
		destination = home_position + Vector3(sin(phase + Time.get_ticks_msec() * 0.00025) * 7.0, 0, cos(phase + Time.get_ticks_msec() * 0.00021) * 7.0)
	if target != null and is_instance_valid(target):
		var target_point: Vector3 = target.global_position + Vector3(0, 1.0, 0)
		aim_at(target_point)
		var distance := global_position.distance_to(target.global_position)
		if reload_remaining <= 0.0 and distance < 105.0 and main_ref.has_line_of_sight(global_position + Vector3(0, 1.5, 0), target_point, self, target):
			fire(target_point)
	_drive_toward(destination, delta, 0.72 if target == null else 0.58)

func _drive_toward(destination: Vector3, delta: float, multiplier: float):
	var flat_destination := Vector3(destination.x, global_position.y, destination.z)
	var difference := flat_destination - global_position
	var desired := Vector3.ZERO
	if difference.length() > 4.0:
		var direction := difference.normalized()
		desired = direction * speed * multiplier
		var desired_yaw := atan2(-direction.x, -direction.z)
		rotation.y = lerp_angle(rotation.y, desired_yaw, clampf(delta * 2.8, 0.0, 1.0))
	velocity = velocity.move_toward(desired, 8.0 * delta)
	move_and_slide()
	if get_slide_collision_count() > 0 and desired.length_squared() > 0.01:
		var normal := get_slide_collision(0).get_normal()
		var tangent := Vector3(-normal.z, 0, normal.x).normalized()
		if tangent.dot(desired) < 0:
			tangent = -tangent
		velocity = tangent * speed * 0.55
	global_position.x = clampf(global_position.x, -172.0, 172.0)
	global_position.z = clampf(global_position.z, -172.0, 172.0)

func aim_at(point: Vector3):
	if turret == null or barrel_pivot == null:
		return
	var direction := (point - turret.global_position).normalized()
	if direction.length_squared() < 0.01:
		return
	var desired_yaw := atan2(-direction.x, -direction.z) - rotation.y
	turret.rotation.y = lerp_angle(turret.rotation.y, wrapf(desired_yaw, -PI, PI), 0.22)
	var horizontal := Vector2(direction.x, direction.z).length()
	var desired_pitch := clampf(atan2(direction.y, horizontal), -0.18, 0.38)
	barrel_pivot.rotation.x = lerp_angle(barrel_pivot.rotation.x, desired_pitch, 0.22)

func fire(target_point: Vector3 = Vector3(999999, 999999, 999999)):
	if dead or reload_remaining > 0.0 or main_ref == null or main_ref.state != "playing" or main_ref.map_open:
		return false
	if muzzle == null:
		return false
	var point := target_point
	if point.x > 900000:
		point = main_ref.aim_point
	var direction := (point - muzzle.global_position).normalized()
	if direction.length_squared() < 0.01:
		direction = -muzzle.global_transform.basis.z
	main_ref.spawn_projectile(muzzle.global_position, direction, damage, team, self)
	reload_remaining = reload_time
	if main_ref.has_method("on_tank_fired"):
		main_ref.on_tank_fired(self)
	return true

func take_damage(amount: float, _source = null):
	if dead or main_ref == null or main_ref.state != "playing":
		return
	health = maxf(0.0, health - amount)
	if team == "enemy":
		spotted = true
	if health <= 0.0:
		_die()

func _die():
	dead = true
	velocity = Vector3.ZERO
	collision_layer = 0
	collision_mask = 0
	visible = false
	remove_from_group("tanks")
	set_physics_process(false)
	if main_ref != null:
		main_ref.on_tank_destroyed(self)

func get_forward() -> Vector3:
	if turret != null:
		return -turret.global_transform.basis.z
	return -global_transform.basis.z
