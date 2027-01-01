extends Node3D

const TankScript = preload("res://scripts/tank.gd")
const WorldBuilderScript = preload("res://scripts/world_builder.gd")
const ProjectileScript = preload("res://scripts/projectile.gd")
const MapViewScript = preload("res://scripts/map_view.gd")

var world: Node3D = null
var actors: Node3D = null
var projectiles: Node3D = null
var camera: Camera3D = null
var ui_layer: CanvasLayer = null

var state := "garage"
var mission_mode := "campaign"
var selected_tank := "t34"
var player = null
var ally = null
var objectives: Array = []
var objective_markers := {}
var training_destroyed := 0
var mission_time := 0.0
var kills := 0
var shots := 0
var spot_timer := 0.0
var notice_time := 0.0

var map_open := false
var scope_active := false
var aim_point := Vector3(0, 1, -50)
var map_mark := Vector3.ZERO
var has_map_mark := false

var menu_root: Control = null
var hud_root: Control = null
var map_root: Control = null
var pause_root: Control = null
var result_root: Control = null
var menu_stats_label: Label = null
var hud_health: ProgressBar = null
var hud_health_label: Label = null
var hud_ammo: Label = null
var hud_objective: Label = null
var hud_ally: Label = null
var hud_speed: Label = null
var crosshair: Label = null
var notice_label: Label = null
var map_view: Control = null
var map_status: Label = null
var result_title: Label = null
var result_text: Label = null

func _ready():
	randomize()
	world = Node3D.new()
	world.name = "World"
	add_child(world)
	actors = Node3D.new()
	actors.name = "Tanks"
	add_child(actors)
	projectiles = Node3D.new()
	projectiles.name = "Projectiles"
	add_child(projectiles)
	camera = Camera3D.new()
	camera.name = "Camera"
	camera.near = 0.1
	camera.far = 600.0
	add_child(camera)
	camera.current = true
	_make_ui()
	_build_world()
	_spawn_showcase()
	_show_garage()

func _build_world():
	_clear_children(world)
	var builder = WorldBuilderScript.new()
	builder.main_ref = self
	world.add_child(builder)
	builder.build()

func _clear_children(node: Node):
	for child in node.get_children():
		node.remove_child(child)
		child.queue_free()

func _spawn_showcase():
	player = _spawn_tank("Т-34", "player", Vector3(0, 1, -135), selected_tank)
	ally = _spawn_tank("Север", "ally", Vector3(11, 1, -135), "t34")

func _spawn_tank(display_name: String, team: String, spawn_position: Vector3, type_id: String = "t34", objective: String = "", dummy: bool = false):
	var tank = TankScript.new()
	tank.setup(self, display_name, team, spawn_position, type_id, objective, dummy)
	actors.add_child(tank)
	return tank

func _make_ui():
	ui_layer = CanvasLayer.new()
	ui_layer.name = "Interface"
	add_child(ui_layer)
	_make_menu()
	_make_hud()
	_make_map()
	_make_pause()
	_make_result()

func _full_control(control_name: String, parent: Node = null) -> Control:
	var control := Control.new()
	control.name = control_name
	if parent == null:
		ui_layer.add_child(control)
	else:
		parent.add_child(control)
	control.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	control.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return control

func _background(parent: Control, color: Color):
	var rect := ColorRect.new()
	rect.color = color
	rect.mouse_filter = Control.MOUSE_FILTER_STOP
	parent.add_child(rect)
	rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return rect

func _panel(parent: Node, rect: Rect2, color: Color = Color(0.055, 0.085, 0.09, 0.94), border: Color = Color(0.35, 0.46, 0.43)) -> Panel:
	var panel := Panel.new()
	panel.position = rect.position
	panel.size = rect.size
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := _style(color, border)
	panel.add_theme_stylebox_override("panel", style)
	parent.add_child(panel)
	return panel

func _style(color: Color, border: Color = Color(0.35, 0.46, 0.43)) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = color
	style.border_color = border
	style.border_width_left = 1
	style.border_width_top = 1
	style.border_width_right = 1
	style.border_width_bottom = 1
	style.corner_radius_top_left = 5
	style.corner_radius_top_right = 5
	style.corner_radius_bottom_left = 5
	style.corner_radius_bottom_right = 5
	return style

func _label(parent: Node, text: String, rect: Rect2, font_size: int = 18, color: Color = Color(0.91, 0.94, 0.88)) -> Label:
	var label := Label.new()
	label.text = text
	label.position = rect.position
	label.size = rect.size
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", color)
	parent.add_child(label)
	return label

func _button(parent: Node, text: String, rect: Rect2, callback: Callable = Callable()) -> Button:
	var button := Button.new()
	button.text = text
	button.position = rect.position
	button.size = rect.size
	button.focus_mode = Control.FOCUS_NONE
	button.add_theme_font_size_override("font_size", 18)
	button.add_theme_color_override("font_color", Color(0.94, 0.96, 0.89))
	button.add_theme_color_override("font_hover_color", Color(1.0, 0.86, 0.45))
	button.add_theme_stylebox_override("normal", _style(Color(0.12, 0.20, 0.21), Color(0.42, 0.55, 0.48)))
	button.add_theme_stylebox_override("hover", _style(Color(0.22, 0.32, 0.29), Color(0.90, 0.70, 0.30)))
	button.add_theme_stylebox_override("pressed", _style(Color(0.30, 0.38, 0.28), Color(0.95, 0.78, 0.35)))
	if callback.is_valid():
		button.pressed.connect(callback)
	parent.add_child(button)
	return button

func _make_menu():
	menu_root = _full_control("GarageMenu")
	_background(menu_root, Color(0.025, 0.05, 0.06, 0.58))
	_panel(menu_root, Rect2(42, 36, 570, 648))
	_panel(menu_root, Rect2(632, 36, 606, 648))
	_label(menu_root, "СТАЛЬНОЙ РУБЕЖ", Rect2(72, 62, 510, 58), 38, Color(0.94, 0.77, 0.36))
	_label(menu_root, "Одиночная 3D-игра · Godot 4 · Windows", Rect2(74, 122, 510, 30), 17, Color(0.67, 0.80, 0.76))
	_label(menu_root, "Одна карта. Четыре района. Три моста.\nВыберите танк и начните операцию.", Rect2(74, 176, 500, 82), 21, Color(0.91, 0.94, 0.86))
	_label(menu_root, "Задача операции", Rect2(74, 282, 500, 28), 18, Color(0.67, 0.80, 0.76))
	_label(menu_root, "Зачистите мельницу, товарный разъезд,\nкарьер и яблоневый сад. Союзник выполнит\nваш маршрут, а враги появятся на карте\nтолько после обнаружения.", Rect2(74, 316, 500, 130), 18, Color(0.91, 0.94, 0.86))
	_button(menu_root, "НАЧАТЬ ОПЕРАЦИЮ", Rect2(74, 478, 280, 58), start_mission.bind("campaign"))
	_button(menu_root, "УЧЕБНЫЙ ПОЛИГОН", Rect2(370, 478, 210, 58), start_mission.bind("training"))
	_label(menu_root, "Управление", Rect2(74, 564, 500, 26), 18, Color(0.67, 0.80, 0.76))
	_label(menu_root, "WASD — движение  ·  Мышь — башня\nЛКМ — выстрел  ·  ПКМ — оптика\nM — карта и метка  ·  F5 — быстрый рестарт", Rect2(74, 596, 510, 76), 16, Color(0.91, 0.94, 0.86))
	_label(menu_root, "ГАРАЖ / ВЫБОР ТАНКА", Rect2(664, 62, 540, 36), 25, Color(0.94, 0.77, 0.36))
	_button(menu_root, "Т-34  ·  универсальный", Rect2(664, 122, 270, 52), select_tank.bind("t34"))
	_button(menu_root, "КВ-1  ·  тяжёлый", Rect2(950, 122, 250, 52), select_tank.bind("kv"))
	_button(menu_root, "Пантера  ·  быстрый", Rect2(664, 186, 270, 52), select_tank.bind("panther"))
	_label(menu_root, "Характеристики", Rect2(664, 264, 540, 28), 18, Color(0.67, 0.80, 0.76))
	menu_stats_label = _label(menu_root, "", Rect2(664, 302, 536, 176), 19, Color(0.91, 0.94, 0.86))
	_label(menu_root, "Карта и союзник", Rect2(664, 494, 540, 28), 18, Color(0.67, 0.80, 0.76))
	_label(menu_root, "Откройте карту клавишей M и нажмите на местность.\nМаркер станет приказом для союзника «Север».\nВсе объекты и интерфейс созданы для этой игры.", Rect2(664, 528, 536, 116), 17, Color(0.91, 0.94, 0.86))
	_select_tank_visuals()

func _make_hud():
	hud_root = _full_control("HUD")
	_panel(hud_root, Rect2(20, 18, 410, 112), Color(0.035, 0.07, 0.075, 0.88))
	hud_health_label = _label(hud_root, "Броня", Rect2(36, 28, 370, 26), 18)
	hud_health = ProgressBar.new()
	hud_health.position = Vector2(36, 59)
	hud_health.size = Vector2(370, 18)
	hud_health.show_percentage = false
	hud_health.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_health.add_theme_stylebox_override("background", _style(Color(0.12, 0.16, 0.15), Color(0.25, 0.32, 0.28)))
	hud_health.add_theme_stylebox_override("fill", _style(Color(0.36, 0.72, 0.43), Color(0.36, 0.72, 0.43)))
	hud_root.add_child(hud_health)
	hud_ammo = _label(hud_root, "Готово к выстрелу", Rect2(36, 84, 370, 28), 16, Color(0.94, 0.77, 0.36))
	_panel(hud_root, Rect2(820, 18, 440, 112), Color(0.035, 0.07, 0.075, 0.88))
	_label(hud_root, "ЗАДАЧИ ОПЕРАЦИИ", Rect2(838, 28, 400, 24), 16, Color(0.67, 0.80, 0.76))
	hud_objective = _label(hud_root, "", Rect2(838, 57, 400, 62), 16, Color(0.94, 0.77, 0.36))
	_panel(hud_root, Rect2(20, 142, 330, 66), Color(0.035, 0.07, 0.075, 0.82))
	hud_ally = _label(hud_root, "Союзник", Rect2(36, 154, 300, 42), 16, Color(0.55, 0.85, 0.58))
	_panel(hud_root, Rect2(1030, 614, 230, 86), Color(0.035, 0.07, 0.075, 0.82))
	hud_speed = _label(hud_root, "Скорость: 0 км/ч", Rect2(1044, 630, 202, 28), 16)
	_label(hud_root, "M — карта   ·   F5 — рестарт   ·   Esc — пауза", Rect2(20, 674, 850, 28), 15, Color(0.72, 0.82, 0.76))
	notice_label = _label(hud_root, "", Rect2(410, 148, 610, 44), 18, Color(0.96, 0.82, 0.40))
	notice_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	notice_label.visible = false
	crosshair = _label(hud_root, "+", Rect2(0, 0, 40, 40), 30, Color(0.96, 0.86, 0.48))
	crosshair.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	crosshair.vertical_alignment = VERTICAL_ALIGNMENT_CENTER

func _make_map():
	map_root = _full_control("Map")
	_background(map_root, Color(0.02, 0.04, 0.05, 0.86))
	_panel(map_root, Rect2(240, 40, 800, 640))
	_label(map_root, "ТАКТИЧЕСКАЯ КАРТА", Rect2(270, 62, 500, 38), 27, Color(0.94, 0.77, 0.36))
	_button(map_root, "ЗАКРЫТЬ  [M]", Rect2(884, 60, 130, 38), close_map)
	map_view = MapViewScript.new()
	map_view.main_ref = self
	map_view.position = Vector2(270, 120)
	map_view.size = Vector2(740, 450)
	map_root.add_child(map_view)
	map_status = _label(map_root, "ЛКМ — отметить маршрут и отправить союзника. Вражеские цели видны только после обнаружения.", Rect2(270, 586, 740, 70), 16, Color(0.82, 0.90, 0.82))
	map_root.visible = false

func _make_pause():
	pause_root = _full_control("Pause")
	_background(pause_root, Color(0.02, 0.04, 0.05, 0.76))
	_panel(pause_root, Rect2(390, 190, 500, 340))
	_label(pause_root, "ПАУЗА", Rect2(430, 226, 420, 52), 36, Color(0.94, 0.77, 0.36))
	_label(pause_root, "Бой приостановлен", Rect2(430, 292, 420, 34), 19)
	_button(pause_root, "ПРОДОЛЖИТЬ", Rect2(430, 354, 420, 54), resume_game)
	_button(pause_root, "БЫСТРЫЙ РЕСТАРТ  [F5]", Rect2(430, 424, 420, 54), restart_mission)
	_button(pause_root, "В ГАРАЖ", Rect2(430, 494, 420, 44), return_to_garage)
	pause_root.visible = false

func _make_result():
	result_root = _full_control("Result")
	_background(result_root, Color(0.02, 0.04, 0.05, 0.78))
	_panel(result_root, Rect2(330, 160, 620, 400))
	result_title = _label(result_root, "", Rect2(370, 198, 540, 60), 38, Color(0.94, 0.77, 0.36))
	result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_text = _label(result_root, "", Rect2(380, 282, 520, 130), 20, Color(0.91, 0.94, 0.86))
	result_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_button(result_root, "Ещё раз  [F5]", Rect2(380, 438, 250, 56), restart_mission)
	_button(result_root, "В гараж", Rect2(650, 438, 250, 56), return_to_garage)
	result_root.visible = false

func _select_tank_visuals():
	if menu_stats_label == null:
		return
	match selected_tank:
		"kv":
			menu_stats_label.text = "КВ-1\nБроня: 180  ·  Скорость: 8 м/с\nУрон: 68  ·  Перезарядка: 4,8 с\n\nТяжёлый танк для прямого боя."
		"panther":
			menu_stats_label.text = "Пантера\nБроня: 110  ·  Скорость: 14 м/с\nУрон: 52  ·  Перезарядка: 3,2 с\n\nБыстрый танк для обходных маршрутов."
		_:
			menu_stats_label.text = "Т-34\nБроня: 140  ·  Скорость: 11 м/с\nУрон: 56  ·  Перезарядка: 3,8 с\n\nСбалансированный выбор для операции."

func select_tank(type_id: String):
	selected_tank = type_id
	_select_tank_visuals()

func _show_garage():
	state = "garage"
	map_open = false
	scope_active = false
	menu_root.visible = true
	hud_root.visible = false
	map_root.visible = false
	pause_root.visible = false
	result_root.visible = false
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func return_to_garage():
	state = "garage"
	_clear_children(actors)
	_clear_children(projectiles)
	objectives.clear()
	objective_markers.clear()
	_build_world()
	_spawn_showcase()
	_show_garage()

func start_mission(mode: String):
	mission_mode = mode
	_reset_mission()

func restart_mission():
	start_mission(mission_mode)

func _reset_mission():
	state = "playing"
	map_open = false
	scope_active = false
	has_map_mark = false
	mission_time = 0.0
	kills = 0
	shots = 0
	training_destroyed = 0
	spot_timer = 0.0
	objectives.clear()
	objective_markers.clear()
	_clear_children(actors)
	_clear_children(projectiles)
	_build_world()
	player = _spawn_tank("Танк командира", "player", Vector3(0, 1, -135), selected_tank)
	ally = _spawn_tank("Север", "ally", Vector3(11, 1, -135), "t34")
	if mission_mode == "training":
		_setup_training()
	else:
		_setup_campaign()
	menu_root.visible = false
	hud_root.visible = true
	map_root.visible = false
	pause_root.visible = false
	result_root.visible = false
	notice_label.visible = false
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	_update_camera(0.0)
	_update_hud()
	if mission_mode == "training":
		notice("Учебный полигон: уничтожьте три мишени.")
	else:
		notice("Выберите маршрут на карте [M]. Союзник готов.")

func _setup_campaign():
	objectives = [
		{"id": "mill", "title": "Мельница", "position": Vector3(-90, 0, -80), "done": false},
		{"id": "rail", "title": "Разъезд", "position": Vector3(90, 0, -70), "done": false},
		{"id": "quarry", "title": "Карьер", "position": Vector3(-105, 0, 95), "done": false},
		{"id": "orchard", "title": "Яблоневый сад", "position": Vector3(105, 0, 95), "done": false}
	]
	for objective in objectives:
		var guard_position: Vector3 = objective.position + Vector3(0, 1, 0)
		var guard = _spawn_tank("Враг · " + objective.title, "enemy", guard_position, "t34", objective.id)
		guard.home_position = guard_position
		_make_objective_marker(objective)
	# Two mobile enemies make the open map feel alive without blocking objectives.
	_spawn_tank("Вражеский разведчик", "enemy", Vector3(0, 1, 45), "panther")
	_spawn_tank("Вражеский патруль", "enemy", Vector3(125, 1, 20), "t34")

func _setup_training():
	objectives = [{"id": "training", "title": "Три учебные мишени", "position": Vector3(0, 0, -80), "done": false}]
	for i in range(3):
		var target = _spawn_tank("Мишень %d" % (i + 1), "enemy", Vector3(-20 + i * 20, 1, -70), "t34", "", true)
		target.ai_enabled = false
	_make_objective_marker(objectives[0])

func _make_objective_marker(objective: Dictionary):
	var marker := Node3D.new()
	marker.position = objective.position + Vector3(0, 0.3, 0)
	world.add_child(marker)
	var ring := MeshInstance3D.new()
	var cylinder_mesh := CylinderMesh.new()
	cylinder_mesh.top_radius = 3.5
	cylinder_mesh.bottom_radius = 3.5
	cylinder_mesh.height = 0.18
	ring.mesh = cylinder_mesh
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(0.95, 0.68, 0.20, 0.72)
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.emission_enabled = true
	material.emission = Color(0.95, 0.45, 0.10)
	ring.material_override = material
	marker.add_child(ring)
	var label := Label3D.new()
	label.text = objective.title
	label.position = Vector3(0, 5, 0)
	label.font_size = 26
	label.pixel_size = 0.01
	label.modulate = Color(0.98, 0.80, 0.35)
	label.outline_size = 4
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	marker.add_child(label)
	objective_markers[objective.id] = marker

func _unhandled_input(event):
	if event is InputEventKey and event.pressed and not event.echo:
		var key: int = event.physical_keycode
		if key == KEY_ESCAPE:
			if map_open:
				close_map()
			elif state == "playing":
				pause_game()
			elif state == "paused":
				resume_game()
			get_viewport().set_input_as_handled()
		elif key == KEY_M and state == "playing":
			toggle_map()
			get_viewport().set_input_as_handled()
		elif key == KEY_F5 and state in ["playing", "paused", "result"]:
			restart_mission()
			get_viewport().set_input_as_handled()
		elif key == KEY_R and state == "playing" and player != null and is_instance_valid(player):
			player.reload_remaining = player.reload_time
			notice("Перезарядка начата.")
			get_viewport().set_input_as_handled()
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_RIGHT:
			if event.pressed and state == "playing" and not map_open:
				scope_active = true
			elif not event.pressed:
				scope_active = false
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed and state == "playing" and not map_open:
			if player != null and is_instance_valid(player) and not player.dead:
				player.fire()

func _process(delta: float):
	if state == "playing" and not map_open:
		mission_time += delta
		_update_aim()
		if player != null and is_instance_valid(player) and not player.dead:
			player.aim_at(aim_point)
		_update_spotting(delta)
		_update_hud()
	if player != null and is_instance_valid(player) and state in ["playing", "paused", "result"]:
		_update_camera(delta)
	elif state == "garage":
		_update_garage_camera()
	if notice_time > 0.0:
		notice_time -= delta
		if notice_time <= 0.0 and notice_label != null:
			notice_label.visible = false
	if map_open and map_status != null:
		map_status.text = "Маркер: %s  ·  ЛКМ — изменить маршрут  ·  M — закрыть" % _format_position(map_mark)

func _update_aim():
	if camera == null or player == null:
		return
	if scope_active:
		var forward := -camera.global_transform.basis.z
		aim_point = camera.global_position + forward * 180.0
		aim_point.y = maxf(aim_point.y, 1.0)
		return
	var mouse_position := get_viewport().get_mouse_position()
	var origin := camera.project_ray_origin(mouse_position)
	var direction := camera.project_ray_normal(mouse_position)
	var plane := Plane(Vector3.UP, 0.0)
	var hit = plane.intersects_ray(origin, direction)
	if hit != null:
		aim_point = Vector3(hit.x, 1.0, hit.z)
	else:
		aim_point = origin + direction * 180.0
		aim_point.y = 1.0

func _update_camera(_delta: float):
	if camera == null or player == null or not is_instance_valid(player):
		return
	if scope_active and not player.dead and player.turret != null:
		var forward: Vector3 = player.get_forward()
		camera.global_position = player.turret.global_position + forward * 1.2 + Vector3(0, 0.35, 0)
		var target := aim_point
		if camera.global_position.distance_to(target) < 5.0:
			target = camera.global_position + forward * 100.0
		camera.look_at(target, Vector3.UP)
		camera.fov = 25.0
	else:
		var behind: Vector3 = Vector3(0, 8.5, 14).rotated(Vector3.UP, player.rotation.y)
		camera.global_position = player.global_position + behind
		var forward: Vector3 = -player.global_transform.basis.z
		var look_at_point: Vector3 = player.global_position + Vector3(0, 2, 0) + forward * 18.0
		camera.look_at(look_at_point, Vector3.UP)
		camera.fov = 65.0

func _update_garage_camera():
	if camera == null:
		return
	var time := Time.get_ticks_msec() * 0.00007
	camera.global_position = Vector3(sin(time) * 135, 90, cos(time) * 135)
	camera.look_at(Vector3(0, 0, 0), Vector3.UP)
	camera.fov = 60.0

func _update_spotting(delta):
	spot_timer -= delta
	if spot_timer > 0.0:
		return
	spot_timer = 0.25
	for node in actors.get_children():
		if not node.has_method("take_damage") or node.dead or node.team != "enemy":
			continue
		var player_distance := 10000.0
		if player != null and is_instance_valid(player):
			player_distance = player.global_position.distance_to(node.global_position)
		var ally_distance := 10000.0
		if ally != null and is_instance_valid(ally) and not ally.dead:
			ally_distance = ally.global_position.distance_to(node.global_position)
		var visible_by_optics := scope_active and player_distance < 135.0 and has_line_of_sight(player.global_position + Vector3(0, 2, 0), node.global_position + Vector3(0, 1, 0), player, node)
		if player_distance < 75.0 or ally_distance < 65.0 or visible_by_optics:
			node.spotted = true
		if node.name_label != null:
			node.name_label.visible = node.spotted

func _update_hud():
	if player == null or not is_instance_valid(player) or hud_health == null:
		return
	hud_health.max_value = player.max_health
	hud_health.value = player.health
	hud_health_label.text = "Броня: %d / %d" % [int(ceil(player.health)), int(player.max_health)]
	if player.reload_remaining <= 0.0:
		hud_ammo.text = "Готово к выстрелу  ·  ЛКМ"
	else:
		hud_ammo.text = "Перезарядка: %.1f с" % player.reload_remaining
	var remaining_text := ""
	for objective in objectives:
		if not objective.done:
			if remaining_text != "":
				remaining_text += ", "
			remaining_text += objective.title
	if remaining_text == "":
		hud_objective.text = "Все цели выполнены"
	else:
		hud_objective.text = "Осталось: " + remaining_text
	if ally != null and is_instance_valid(ally):
		hud_ally.text = "Союзник «Север»: %s" % ("уничтожен" if ally.dead else "в строю")
	else:
		hud_ally.text = "Союзник «Север»: нет связи"
	hud_speed.text = "Скорость: %d км/ч" % int(player.velocity.length() * 3.6)
	if crosshair != null:
		crosshair.position = get_viewport().get_mouse_position() - Vector2(20, 20)
		crosshair.text = "◉" if scope_active else "+"

func find_target(tank):
	var best = null
	var best_distance := 125.0
	for node in actors.get_children():
		if node == tank or not node.has_method("take_damage") or node.dead or node.team == tank.team:
			continue
		var distance: float = tank.global_position.distance_to(node.global_position)
		if distance < best_distance:
			best_distance = distance
			best = node
	return best

func has_line_of_sight(from: Vector3, to: Vector3, exclude = null, target = null) -> bool:
	var query := PhysicsRayQueryParameters3D.create(from, to, 3)
	if exclude != null and is_instance_valid(exclude):
		query.exclude = [exclude.get_rid()]
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	if hit.is_empty():
		return true
	return target != null and hit.collider == target

func spawn_projectile(origin: Vector3, direction: Vector3, projectile_damage: float, projectile_team: String, shooter):
	var projectile = ProjectileScript.new()
	projectile.position = origin
	projectile.setup(self, shooter, projectile_team, projectile_damage, direction)
	projectiles.add_child(projectile)

func on_tank_fired(tank):
	if tank == player:
		shots += 1
	for node in actors.get_children():
		if node.has_method("take_damage") and not node.dead and node.team == "enemy":
			if tank.global_position.distance_to(node.global_position) < 90.0:
				node.spotted = true

func on_tank_destroyed(tank):
	_spawn_explosion(tank.global_position)
	if tank == player:
		end_game(false)
		return
	if tank.team == "enemy":
		kills += 1
	if tank.objective_id != "":
		for objective in objectives:
			if objective.id == tank.objective_id:
				objective.done = true
				if objective_markers.has(objective.id):
					objective_markers[objective.id].visible = false
	if mission_mode == "training" and tank.training_target:
		training_destroyed += 1
		if training_destroyed >= 3:
			end_game(true)
			return
	elif mission_mode == "campaign" and not objectives.is_empty():
		var all_done := true
		for objective in objectives:
			if not objective.done:
				all_done = false
		if all_done:
			end_game(true)
			return
	_update_hud()

func _spawn_explosion(position: Vector3):
	var flash := MeshInstance3D.new()
	var sphere := SphereMesh.new()
	sphere.radius = 2.0
	sphere.height = 4.0
	flash.mesh = sphere
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(1.0, 0.35, 0.08, 0.82)
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.emission_enabled = true
	material.emission = Color(1.0, 0.20, 0.03)
	flash.material_override = material
	flash.position = position
	projectiles.add_child(flash)
	var tween := flash.create_tween()
	tween.tween_property(flash, "scale", Vector3.ONE * 3.0, 0.35)
	tween.tween_callback(flash.queue_free)

func end_game(victory: bool):
	if state == "result":
		return
	state = "result"
	map_open = false
	scope_active = false
	map_root.visible = false
	pause_root.visible = false
	hud_root.visible = true
	result_root.visible = true
	result_title.text = "ПОБЕДА" if victory else "ТАНК ПОРАЖЁН"
	result_title.add_theme_color_override("font_color", Color(0.55, 0.90, 0.52) if victory else Color(0.95, 0.38, 0.28))
	var minutes := int(mission_time / 60.0)
	var seconds := int(mission_time) % 60
	result_text.text = "%s\nУничтожено: %d  ·  Выстрелов: %d\nВремя боя: %02d:%02d" % ["Все районы зачищены." if victory else "Попробуйте другой маршрут или танк.", kills, shots, minutes, seconds]
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func pause_game():
	if state != "playing":
		return
	state = "paused"
	map_open = false
	map_root.visible = false
	hud_root.visible = false
	pause_root.visible = true
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func resume_game():
	if state != "paused":
		return
	state = "playing"
	pause_root.visible = false
	hud_root.visible = true

func toggle_map():
	if state != "playing":
		return
	map_open = not map_open
	map_root.visible = map_open
	hud_root.visible = not map_open
	scope_active = false
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func close_map():
	map_open = false
	map_root.visible = false
	if state == "playing":
		hud_root.visible = true

func mark_route(point: Vector3):
	map_mark = point
	has_map_mark = true
	if ally != null and is_instance_valid(ally) and not ally.dead:
		ally.order_position = point
		ally.has_order = true
		notice("Союзник «Север» получает маршрут.")
	else:
		notice("Союзник уничтожен. Маркер сохранён на карте.")

func notice(text: String):
	if notice_label == null:
		return
	notice_label.text = text
	notice_label.visible = true
	notice_time = 3.0

func _format_position(point: Vector3) -> String:
	return "X %d · Z %d" % [int(point.x), int(point.z)]
