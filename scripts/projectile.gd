extends Node3D

var main_ref = null
var shooter = null
var team := ""
var damage := 20.0
var velocity := Vector3.ZERO
var lifetime := 4.0
var previous_position := Vector3.ZERO

func setup(main_reference, source, projectile_team, projectile_damage, direction):
	main_ref = main_reference
	shooter = source
	team = projectile_team
	damage = projectile_damage
	velocity = direction.normalized() * 175.0
	previous_position = global_position

func _ready():
	var mesh_instance := MeshInstance3D.new()
	var sphere := SphereMesh.new()
	sphere.radius = 0.20
	sphere.height = 0.40
	sphere.radial_segments = 8
	sphere.rings = 4
	mesh_instance.mesh = sphere
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(1.0, 0.72, 0.25)
	material.emission_enabled = true
	material.emission = Color(1.0, 0.35, 0.08)
	material.emission_energy_multiplier = 2.0
	mesh_instance.material_override = material
	add_child(mesh_instance)
	previous_position = global_position

func _physics_process(delta: float):
	if main_ref == null or main_ref.state != "playing":
		queue_free()
		return
	lifetime -= delta
	if lifetime <= 0.0:
		queue_free()
		return
	var next_position: Vector3 = global_position + velocity * delta
	var query := PhysicsRayQueryParameters3D.create(previous_position, next_position, 3)
	if shooter != null and is_instance_valid(shooter):
		query.exclude = [shooter.get_rid()]
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	if not hit.is_empty():
		var collider = hit.collider
		if collider != null and collider.has_method("take_damage"):
			if collider.team != team or collider == shooter:
				collider.take_damage(damage, shooter)
			else:
				# A friendly tank blocks the shot, but is not damaged.
				pass
		_spawn_impact(hit.position)
		queue_free()
		return
	global_position = next_position
	previous_position = next_position

func _spawn_impact(point: Vector3):
	if main_ref == null:
		return
	var flash := MeshInstance3D.new()
	var sphere := SphereMesh.new()
	sphere.radius = 0.65
	sphere.height = 1.3
	flash.mesh = sphere
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(1.0, 0.45, 0.12, 0.75)
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.emission_enabled = true
	material.emission = Color(1.0, 0.25, 0.05)
	flash.material_override = material
	flash.position = point
	main_ref.projectiles.add_child(flash)
	var tween := flash.create_tween()
	tween.tween_property(flash, "scale", Vector3.ONE * 2.5, 0.18)
	tween.tween_callback(flash.queue_free)
