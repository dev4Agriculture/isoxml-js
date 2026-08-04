import { readFileSync } from "fs"
import { distance } from "@turf/turf"
import { ISOXMLManager } from "../ISOXMLManager"
import { ExtendedGuidancePattern } from "./GuidancePattern"

const coordinateDelta = (a: number[], b: number[]): number =>
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])

const FIXTURE_FILENAME = "guidance-pattern.xml"

const parseFixture = async (filename: string): Promise<ISOXMLManager> => {
    const isoxmlManager = new ISOXMLManager()
    const fixture = readFileSync(`./data/${filename}`, "utf8")
    await isoxmlManager.parseISOXMLFile(fixture, "text/xml")
    return isoxmlManager
}

const getGuidancePattern = (
    isoxmlManager: ISOXMLManager,
    xmlId: string
): ExtendedGuidancePattern => isoxmlManager.xmlReferences[xmlId].entity as ExtendedGuidancePattern

describe("GuidancePattern Entity", () => {
    describe("toGeoJSON", () => {
        it("should convert an AB guidance pattern to a MultiLineString", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN1")

            const geoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePattern)

            expect(geoJSON.type).toBe("MultiLineString")
            expect(geoJSON.coordinates).toHaveLength(1)
            expect(geoJSON.coordinates[0]).toEqual([
                [8, 52],
                [8.001, 52],
            ])
        })

        it("should create left and right swaths from the reference line", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN2")

            const geoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePattern)

            expect(geoJSON.coordinates).toHaveLength(4)
            expect(geoJSON.coordinates[0]).toEqual([
                [8, 52],
                [8.001, 52],
            ])

            const referencePoint = geoJSON.coordinates[0][0]
            const firstLeftDistance = coordinateDelta(geoJSON.coordinates[1][0], referencePoint)
            const secondLeftDistance = coordinateDelta(geoJSON.coordinates[2][0], referencePoint)
            const firstRightDistance = coordinateDelta(geoJSON.coordinates[3][0], referencePoint)
            const firstLeftDistanceMeters = distance(referencePoint, geoJSON.coordinates[1][0], { units: "meters" })

            expect(firstLeftDistance).not.toBe(0)
            expect(firstRightDistance).not.toBe(0)
            expect(firstLeftDistanceMeters).toBeCloseTo(10, 0)
            expect(secondLeftDistance).toBeCloseTo(firstLeftDistance * 2, 5)
            expect(firstRightDistance).toBeCloseTo(firstLeftDistance, 5)
            expect(geoJSON.coordinates[3][0]).not.toEqual(geoJSON.coordinates[1][0])
        })

        it("should create an A+ reference line from heading", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN3")

            const geoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePattern)

            expect(geoJSON.coordinates).toHaveLength(1)
            expect(geoJSON.coordinates[0]).toHaveLength(2)
            expect(geoJSON.coordinates[0][0]).toEqual([8, 52])
            expect(geoJSON.coordinates[0][1][0]).toBeGreaterThan(8)
            expect(geoJSON.coordinates[0][1][1]).toBeCloseTo(52, 4)
        })

        it("should extend and clip guidance lines at the boundary polygon", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN13")

            const geoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePattern)

            expect(geoJSON.coordinates).toHaveLength(3)
            expect(geoJSON.coordinates[0][0][0]).toBeCloseTo(7.999, 6)
            expect(geoJSON.coordinates[0][0][1]).toBeCloseTo(52, 6)
            expect(geoJSON.coordinates[0].at(-1)[0]).toBeCloseTo(7.9993, 6)
            expect(geoJSON.coordinates[1][0][0]).toBeCloseTo(7.9996, 6)
            expect(geoJSON.coordinates[1].at(-1)[0]).toBeCloseTo(8.0004, 6)
            expect(geoJSON.coordinates[2][0][0]).toBeCloseTo(8.0008, 6)
            expect(geoJSON.coordinates[2].at(-1)[0]).toBeCloseTo(8.002, 6)
            expect(geoJSON.coordinates[2].at(-1)[1]).toBeCloseTo(52, 6)
        })

        it("should extend guidance lines without a boundary polygon", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN14")

            const geoJSON = ExtendedGuidancePattern.toGeoJSON(guidancePattern)
            const coordinates = geoJSON.coordinates[0]

            expect(distance(coordinates[0], [8, 52], {units: "meters"})).toBeCloseTo(500, 0)
            expect(distance(coordinates.at(-1), [8.001, 52], {units: "meters"})).toBeCloseTo(500, 0)
        })

        it("should reject unsupported guidance pattern types", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)
            const guidancePattern = getGuidancePattern(isoxmlManager, "GPN4")

            expect(() => ExtendedGuidancePattern.toGeoJSON(guidancePattern)).toThrow()
        })
    })

    describe("fromXML warnings", () => {
        it("should warn for invalid guidance patterns", async () => {
            const isoxmlManager = await parseFixture(FIXTURE_FILENAME)

            expect(isoxmlManager.getWarnings()).toHaveLength(8)
        })
    })
})
