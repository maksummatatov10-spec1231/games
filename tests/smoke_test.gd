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
	if not _require(game.player.reload_remaining > 0.0, "player did not reload after firing"):
		quit(1)
		return
	for i in range(8):
		await physics_frame
	game.start_mission("campaign")
	for i in range(8):
		await physics_frame
	game.toggle_map()
	game.mark_route(Vector3(-90, 0, -80))
	await process_frame
	game.close_map()
	if not _require(game.ally.has_order, "ally did not receive map order"):
		quit(1)
		return
	var routes := [
		[Vector3(0, 0, -135), Vector3(-90, 0, -135), Vector3(-90, 0, -125), Vector3(-75, 0, -120), Vector3(-75, 0, -80), Vector3(-90, 0, -80)],
		[Vector3(0, 0, -135), Vector3(135, 0, -135), Vector3(135, 0, -90), Vector3(97.5, 0, -90), Vector3(97.5, 0, -70), Vector3(90, 0, -70)],
		[Vector3(0, 0, -135), Vector3(0, 0, 20), Vector3(-90, 0, 20), Vector3(-90, 0, 80), Vector3(-105, 0, 95)],
		[Vector3(0, 0, -135), Vector3(135, 0, -135), Vector3(135, 0, -90), Vector3(97.5, 0, -90), Vector3(97.5, 0, 20), Vector3(90, 0, 20), Vector3(90, 0, 95), Vector3(105, 0, 95)],
		[Vector3(165, 0, -135), Vector3(165, 0, 135), Vector3(-165, 0, 135), Vector3(-165, 0, -135)],
		[Vector3(-90, 0, -20), Vector3(-90, 0, 20)],
		[Vector3(0, 0, -20), Vector3(0, 0, 20)],
		[Vector3(90, 0, -20), Vector3(90, 0, 20)]
	]
	for route in routes:
		if not _route_clear(game, route):
			quit(1)
			return
	for node in game.actors.get_children():
		if node.team == "enemy" and node.objective_id != "":
			node.take_damage(1000.0, game.player)
	await process_frame
	if not _require(game.state == "result", "campaign did not reach result screen"):
		quit(1)
		return
	game.restart_mission()
	for i in range(3):
		await physics_frame
	if not _require(game.state == "playing" and game.player.health == game.player.max_health, "quick restart did not restore mission"):
		quit(1)
		return
	game.player.take_damage(10000.0, null)
	await process_frame
	if not _require(game.state == "result", "player death did not reach result screen"):
		quit(1)
		return
	print("SMOKE TEST OK")
	quit(0)

func _route_clear(game, points: Array) -> bool:
	for i in range(points.size() - 1):
		var from: Vector3 = points[i] + Vector3(0, 1, 0)
		var to: Vector3 = points[i + 1] + Vector3(0, 1, 0)
		var query := PhysicsRayQueryParameters3D.create(from, to, 1)
		var hit: Dictionary = game.get_world_3d().direct_space_state.intersect_ray(query)
		if not hit.is_empty():
			print("ROUTE BLOCKED: ", points[i], " -> ", points[i + 1], " at ", hit.position)
			return false
	return true

func _require(condition: bool, message: String) -> bool:
	if not condition:
		print("SMOKE FAIL: ", message)
	return condition
