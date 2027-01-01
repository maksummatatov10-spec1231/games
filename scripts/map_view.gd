extends Control

var main_ref = null
const WORLD_MIN := -170.0
const WORLD_MAX := 170.0

func _ready():
	mouse_filter = Control.MOUSE_FILTER_STOP

func _process(_delta):
	queue_redraw()

func world_to_map(point: Vector3) -> Vector2:
	var size := get_rect().size
	var x := (point.x - WORLD_MIN) / (WORLD_MAX - WORLD_MIN) * size.x
	var z := (point.z - WORLD_MIN) / (WORLD_MAX - WORLD_MIN) * size.y
	return Vector2(x, z)

func map_to_world(point: Vector2) -> Vector3:
	var size := get_rect().size
	var x: float = WORLD_MIN + point.x / maxf(size.x, 1.0) * (WORLD_MAX - WORLD_MIN)
	var z: float = WORLD_MIN + point.y / maxf(size.y, 1.0) * (WORLD_MAX - WORLD_MIN)
	return Vector3(clampf(x, WORLD_MIN, WORLD_MAX), 0.0, clampf(z, WORLD_MIN, WORLD_MAX))

func _draw():
	var rect := get_rect()
	draw_rect(rect, Color(0.055, 0.085, 0.09, 0.98))
	# Fields and the continuous road network.
	draw_rect(Rect2(world_to_map(Vector3(-155, 0, -155)), world_to_map(Vector3(155, 0, 155)) - world_to_map(Vector3(-155, 0, -155))), Color(0.16, 0.23, 0.16))
	var roads := [
		[Vector3(-90, 0, -155), Vector3(-90, 0, 155)],
		[Vector3(0, 0, -155), Vector3(0, 0, 155)],
		[Vector3(90, 0, -155), Vector3(90, 0, 155)],
		[Vector3(-90, 0, -85), Vector3(90, 0, -85)],
		[Vector3(-105, 0, 95), Vector3(100, 0, 95)],
		[Vector3(-170, 0, -125), Vector3(170, 0, -125)],
		[Vector3(-170, 0, 125), Vector3(170, 0, 125)]
	]
	for road in roads:
		draw_line(world_to_map(road[0]), world_to_map(road[1]), Color(0.48, 0.43, 0.32), 5.0, true)
	# River and three bridges.
	var river_a := world_to_map(Vector3(-150, 0, 0))
	var river_b := world_to_map(Vector3(150, 0, 0))
	draw_line(river_a, river_b, Color(0.10, 0.38, 0.52), 18.0, true)
	for x in [-90.0, 0.0, 90.0]:
		var a := world_to_map(Vector3(x - 8, 0, -13))
		var b := world_to_map(Vector3(x + 8, 0, 13))
		draw_rect(Rect2(a, b - a), Color(0.67, 0.52, 0.32))
	# Region labels.
	_map_label("Деревня и мельница", Vector3(-90, 0, -105), Color(0.91, 0.84, 0.62))
	_map_label("Разъезд", Vector3(92, 0, -105), Color(0.91, 0.84, 0.62))
	_map_label("Карьер", Vector3(-105, 0, 115), Color(0.91, 0.84, 0.62))
	_map_label("Яблоневый сад", Vector3(100, 0, 115), Color(0.91, 0.84, 0.62))
	_map_label("Гараж", Vector3(0, 0, -145), Color(0.65, 0.85, 0.91))
	# Objective rings appear only after their guard has been spotted.
	if main_ref != null:
		for objective in main_ref.objectives:
			if objective.done or not _objective_known(objective):
				continue
			var p := world_to_map(objective.position)
			draw_arc(p, 8.0, 0.0, TAU, 24, Color(0.95, 0.72, 0.25), 2.0, true)
			draw_circle(p, 3.0, Color(0.95, 0.72, 0.25))
		# Route to the ally's map mark.
		if main_ref.has_map_mark and main_ref.player != null and is_instance_valid(main_ref.player):
			draw_line(world_to_map(main_ref.player.global_position), world_to_map(main_ref.map_mark), Color(0.95, 0.82, 0.35), 2.0, true)
			draw_circle(world_to_map(main_ref.map_mark), 6.0, Color(0.95, 0.82, 0.35))
		# Friendly units are always known.
		for node in main_ref.actors.get_children():
			if not (node is CharacterBody3D) or not node.has_method("take_damage"):
				continue
			if node.dead:
				continue
			if node.team == "enemy" and not node.spotted:
				# Hidden targets are deliberately not drawn on the map.
				continue
			var p := world_to_map(node.global_position)
			var color := Color(0.35, 0.85, 0.55)
			if node.team == "enemy":
				color = Color(0.95, 0.30, 0.24)
			elif node == main_ref.player:
				color = Color(0.35, 0.72, 1.0)
			draw_circle(p, 6.0 if node == main_ref.player else 4.0, color)
			if node.team == "enemy":
				_map_label("цель", node.global_position + Vector3(0, 0, -5), color)
	# Border and help text.
	draw_rect(rect, Color(0.55, 0.65, 0.59), false, 2.0)

func _objective_known(objective: Dictionary) -> bool:
	for node in main_ref.actors.get_children():
		if node.has_method("take_damage") and node.objective_id == objective.id and node.spotted:
			return true
	return false

func _map_label(text: String, world_position: Vector3, color: Color):
	var p := world_to_map(world_position)
	draw_string(ThemeDB.fallback_font, p, text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, color)

func _gui_input(event):
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if main_ref != null:
			main_ref.mark_route(map_to_world(event.position))
			accept_event()
