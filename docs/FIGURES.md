# Figures: a design, not built yet

A persona can be more than a statue: a 3D figure that stands, walks and speaks. This is optional in every way. A world
without any figure is complete, nobody has to make one, and nobody has to share one.

**What a figure is.** A folder that can be copied:

    figures/<name>/figure.toml       who made it, its licence, what it may be used for
    figures/<name>/body.glb          the mesh with a standard skeleton
    figures/<name>/looks/...         clothes, hair, materials
    figures/<name>/walk.glb          movements, with the credits of whoever recorded them

**Use one for your persona:** `figure = "<name>"` in `persona.toml`. The statue stays until the figure is loaded, and
returns if it cannot be.

**Share one.** `figure.toml` says, and the world shows it wherever the figure is offered: the maker, the licence, whether
it may be changed, whether it may be used for money, the credits that must travel with it, and whose likeness it is. A
likeness of a living person needs their written yes. A figure without these lines is not taken into a list of shared ones.

**Kept apart from the platform.** Figures are large and have licences of their own, so they are packs that one fetches,
never part of this repository.
