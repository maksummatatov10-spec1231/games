extends SceneTree

func _initialize():
	call_deferred("_run")

func _run():
	var packed = load("res://scenes/main.tscn")
	var game = packed.instantiate()
	root.add_child(game)
	await process_frame
	game.start_mission("training")
	for i in range(8):
		await physics_frame
	game.toggle_map()
	game.mark_route(Vector3(0, 0, -70))
	await process_frame
	game.close_map()
	if game.player != null:
		game.player.fire(Vector3(0, 1, -70))
	for i in range(8):
		await physics_frame
	game.start_mission("campaign")
	for i in range(8):
		await physics_frame
	game.toggle_map()
	game.mark_route(Vector3(-90, 0, -80))
	await process_frame
	game.close_map()
	for node in game.actors.get_children():
		if node.team == "enemy" and node.objective_id == "mill":
			node.take_damage(1000.0, game.player)
			break
	for i in range(4):
		await physics_frame
	print("SMOKE TEST OK")
	quit(0)
