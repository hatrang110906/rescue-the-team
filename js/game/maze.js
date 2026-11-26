// js/game/maze.js

export const GRID_SIZE = 12;

export const CELL_TYPES = {
    EMPTY: '.',
    WALL: '#',
    START: 'S',
    EXIT: 'E',
    TRAP: 'T',
    TREASURE: 'B',
    H1: 'H1',
    H2: 'H2',
    H3: 'H3',
    H4: 'H4',
    H5: 'H5'
};

export const TEAM_MEMBERS = [
    { id: 'H1', key: 'rescuedHaTrang', name: 'Hà Trang' },
    { id: 'H2', key: 'rescuedUyenNhi', name: 'Uyển Nhi' },
    { id: 'H3', key: 'rescuedQuynhAnh', name: 'Quỳnh Anh' },
    { id: 'H4', key: 'rescuedHaiAnh', name: 'Hải Anh' },
    { id: 'H5', key: 'rescuedToQuan', name: 'Tô Quân' }
];

export const MAPS = [
    {
        id: 0,
        name: 'Map 1: Classic (3 Traps - Easy)',
        grid: [
            ['S', '.', '#', '.', 'H1', '.', '.', '#', '.', '.', '.', '.'],
            ['.', '.', '#', '.', '#', '#', '.', '#', '.', '#', '#', '.'],
            ['.', '#', '#', '.', '.', '.', '.', '.', '.', '#', '.', '.'],
            ['.', '.', 'T', '#', '#', '.', '#', '#', '.', '.', '.', '#'],
            ['#', '.', '.', '.', '.', '.', 'H3', '#', 'B', '#', '.', '.'],
            ['.', '.', '#', '#', '#', '.', '#', '#', '.', '#', '#', '.'],
            ['H2', '.', '.', '.', '#', '.', '.', '.', '.', '.', '.', 'H5'],
            ['.', '#', '#', '.', '#', '#', '#', '.', '#', '#', '.', '#'],
            ['.', '.', '.', '.', '.', 'T', '.', '.', '#', '.', '.', '.'],
            ['#', '#', '.', '#', '#', '#', '.', '#', '#', '.', '#', '.'],
            ['.', '.', 'H4', '.', '.', '.', '.', 'T', '.', '.', '#', '.'],
            ['.', '#', '#', '#', '.', '#', '#', '#', '.', '.', '.', 'E']
        ]
    },
    {
        id: 1,
        name: 'Map 2: Twin Corridors (5 Traps - Medium)',
        grid: [
            ['S', '.', '.', '#', '.', '.', 'H1', '.', '#', '.', '.', '.'],
            ['#', '#', '.', '#', '.', '#', '#', '.', '#', '.', '#', '.'],
            ['.', '.', '.', '.', '.', 'T', '.', '.', '.', '.', '#', '.'],
            ['.', '#', '#', '#', '#', '#', '.', '#', '#', '.', '#', '.'],
            ['.', '.', 'T', '.', '.', '.', '.', 'H3', '#', 'B', '.', '.'],
            ['#', '.', '#', '#', '.', '#', '#', '#', '#', '#', '#', '.'],
            ['H2', '.', '.', '#', '.', '.', '.', 'T', '.', '.', '.', 'H5'],
            ['.', '#', '.', '#', '#', '#', '.', '#', '.', '#', '#', '.'],
            ['.', '#', '.', '.', 'T', '.', '.', '#', '.', '.', '.', '.'],
            ['.', '#', '#', '#', '.', '#', '.', '#', '#', '#', '.', '#'],
            ['.', '.', 'H4', '.', '.', '#', '.', '.', 'T', '.', '.', '.'],
            ['#', '#', '#', '.', '.', '#', '#', '.', '.', '#', '.', 'E']
        ]
    },
    {
        id: 2,
        name: 'Map 3: Fortress Labyrinth (7 Traps - Hard)',
        grid: [
            ['S', '.', '#', '.', '.', 'T', '.', '#', 'H1', '.', '.', '.'],
            ['.', '.', '#', '.', '#', '#', '.', '#', '#', '#', '.', '#'],
            ['.', '#', '#', '.', '.', '.', '.', 'T', '.', '.', '.', '.'],
            ['.', '.', 'T', '#', '#', '#', '.', '#', '#', '.', '#', '.'],
            ['#', '#', '.', '.', 'H3', '#', '.', '.', 'B', '.', '#', '.'],
            ['.', '.', '.', '#', '#', '#', '#', '#', '#', '.', '#', '.'],
            ['H2', '#', '.', '.', 'T', '.', '.', '.', '.', '.', '.', 'H5'],
            ['.', '#', '#', '#', '.', '#', '#', 'T', '#', '#', '.', '#'],
            ['.', '.', 'T', '.', '.', '.', '#', '.', '.', '#', '.', '.'],
            ['#', '.', '#', '#', '#', '.', '#', '#', '.', '#', '#', '.'],
            ['.', '.', '.', 'H4', '.', '.', 'T', '.', '.', '.', '.', '.'],
            ['.', '#', '#', '#', '#', '.', '#', '#', '#', '.', '.', 'E']
        ]
    }
];

export let CURRENT_MAP_INDEX = 0;

export function setActiveMap(index) {
    const idx = Number(index);
    if (idx >= 0 && idx < MAPS.length) {
        CURRENT_MAP_INDEX = idx;
    }
    return MAPS[CURRENT_MAP_INDEX];
}

export function getActiveMapGrid() {
    return MAPS[CURRENT_MAP_INDEX].grid.map((row) => [...row]);
}

export class Maze {
    constructor() {
        this.rows = GRID_SIZE;
        this.cols = GRID_SIZE;
        this.size = GRID_SIZE;
        this.loadActiveMap();
    }

    loadActiveMap() {
        this.grid = getActiveMapGrid();
        this.startPos = { x: 0, y: 0 };
        this.exitPos = { x: 11, y: 11 };

        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                if (this.grid[y][x] === CELL_TYPES.START) {
                    this.startPos = { x, y };
                } else if (this.grid[y][x] === CELL_TYPES.EXIT) {
                    this.exitPos = { x, y };
                }
            }
        }
    }

    getCell(x, y) {
        if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) {
            return CELL_TYPES.WALL;
        }
        return this.grid[y][x];
    }

    isWall(x, y) {
        return this.getCell(x, y) === CELL_TYPES.WALL;
    }

    isWalkable(x, y) {
        return !this.isWall(x, y);
    }
}