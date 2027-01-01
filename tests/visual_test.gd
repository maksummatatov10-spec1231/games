extends SceneTree

const OUTPUT_DIR := "res://docs/screenshots"
var game = null
var failed := false

func _initialize():
	call_deferred("_run")

func _run():
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUTPUT_DIR))
	var packed = load("res://scenes/main.tscn")
	game = packed.instantiate()
	root.add_child(game)
	await _frames(12)
	await _capture("01_garage.png")

	game.start_mission("campaign")
	await _frames(8)
	_freeze_actors()
	_stage_combat()
	await _frames(8)
	await _capture("02_combat.png")

	game.scope_active = true
	game.aim_point = Vector3(0, 1, -45)
	game.player.aim_at(game.aim_point)
	game._update_camera(0.0)
	await _frames(8)
	await _capture("03_optics.png")
	game.scope_active = false

	game.toggle_map()
	await _frames(5)
	await _capture("04_map.png")
	game.close_map()

	game.pause_game()
	await _frames(4)
	await _capture("05_pause.png")
	game.resume_game()

	await _stage_region("06_village.png", Vector3(-75, 1, -80), Vector3(-90, 1, -110))
	await _stage_region("07_railway.png", Vector3(97.5, 1, -70), Vector3(90, 1, -85))
	await _stage_region("08_quarry.png", Vector3(-90, 1, 80), Vector3(-105, 1, 95))
	await _stage_region("09_orchard.png", Vector3(90, 1, 80), Vector3(105, 1, 95))

	game.start_mission("training")
	await _frames(6)
	_freeze_actors()
	_stage_player(Vector3(0, 1, -115), Vector3(0, 1, -70))
	await _frames(6)
	await _capture("10_training.png")

	game.start_mission("campaign")
	await _frames(5)
	_freeze_actors()
	for node in game.actors.get_children():
		if node.team == "enemy" and node.objective_id != "":
			node.take_damage(1000.0, game.player)
	await _frames(5)
	await _capture("11_victory.png")

	game.restart_mission()
	await _frames(5)
	game.player.take_damage(10000.0, null)
	await _frames(5)
	await _capture("12_defeat.png")

	if failed:
		quit(1)
		return
	print("VISUAL TEST OK")
	quit(0)

func _frames(count: int):
	for i in range(count):
		await process_frame

func _capture(file_name: String):
	await RenderingServer.frame_post_draw
	var image: Image = root.get_texture().get_image()
	if image == null or image.is_empty():
		failed = true
		print("VISUAL FAIL: empty image ", file_name)
		return
	var path := ProjectSettings.globalize_path(OUTPUT_DIR.path_join(file_name))
	var error: int = image.save_png(path)
	if error != OK:
		failed = true
		print("VISUAL FAIL: cannot save ", path, " error ", error)
		return
	print("SCREENSHOT ", file_name, " ", image.get_width(), "x", image.get_height())

func _freeze_actors():
	for node in game.actors.get_children():
		node.ai_enabled = false
		node.velocity = Vector3.ZERO
	game._clear_children(game.projectiles)

func _stage_combat():
	var enemies: Array = []
	for node in game.actors.get_children():
		if node.team == "enemy":
			enemies.append(node)
	if enemies.size() > 0:
		enemies[0].global_position = Vector3(0, 1, -45)
		enemies[0].spotted = true
		enemies[0].name_label.visible = true
	if enemies.size() > 1:
		enemies[1].global_position = Vector3(-18, 1, -55)
		enemies[1].spotted = false
		enemies[1].name_label.visible = false
	_stage_player(Vector3(0, 1, -115), Vector3(0, 1, -45))
	if game.ally != null:
		game.ally.global_position = Vector3(12, 1, -112)
		game.ally.rotation.y = 0.0

func _stage_region(file_name: String, player_position: Vector3, target: Vector3):
	_freeze_actors()
	_stage_player(player_position, target)
	await _frames(6)
	await _capture(file_name)

func _stage_player(player_position: Vector3, target: Vector3):
	if game.player == null:
		failed = true
		return
	game.player.global_position = player_position
	game.player.velocity = Vector3.ZERO
	var direction: Vector3 = (target - player_position).normalized()
	game.player.rotation.y = atan2(-direction.x, -direction.z)
	game.aim_point = target
	game.player.aim_at(target)
	game._update_camera(0.0)
