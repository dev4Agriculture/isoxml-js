import { readFileSync } from "fs"
import { ISOXMLManager } from "../ISOXMLManager"
import { ExtendedGuidanceGroup } from "./GuidanceGroup"
import { ExtendedGuidancePattern } from "./GuidancePattern"

const getGuidancePattern = (
    isoxmlManager: ISOXMLManager,
    xmlId: string
): ExtendedGuidancePattern => isoxmlManager.xmlReferences[xmlId].entity as ExtendedGuidancePattern

describe("GuidanceGroup Entity", () => {
    describe("toGeoJSON", () => {
        it("should combine its guidance patterns and clip them at its own boundary polygon", async () => {
            const isoxmlManager = new ISOXMLManager()
            const fixture = readFileSync(`./data/guidance-pattern.xml`, "utf8")
            await isoxmlManager.parseISOXMLFile(fixture, "text/xml")

            const patternWithBoundary = getGuidancePattern(isoxmlManager, "GPN13")
            const patternWithoutBoundary = getGuidancePattern(isoxmlManager, "GPN14")
            const guidanceGroup = new ExtendedGuidanceGroup({
                GuidancePattern: [patternWithoutBoundary],
                BoundaryPolygon: patternWithBoundary.attributes.BoundaryPolygon
            }, isoxmlManager)

            const geoJSON = ExtendedGuidanceGroup.toGeoJSON(guidanceGroup)

            expect(geoJSON.type).toBe("MultiLineString")
            expect(geoJSON.coordinates).toHaveLength(3)
            expect(geoJSON.coordinates[0][0][0]).toBeCloseTo(7.999, 6)
            expect(geoJSON.coordinates[0].at(-1)[0]).toBeCloseTo(7.9993, 6)
            expect(geoJSON.coordinates[1][0][0]).toBeCloseTo(7.9996, 6)
            expect(geoJSON.coordinates[1].at(-1)[0]).toBeCloseTo(8.0004, 6)
            expect(geoJSON.coordinates[2][0][0]).toBeCloseTo(8.0008, 6)
            expect(geoJSON.coordinates[2].at(-1)[0]).toBeCloseTo(8.002, 6)
        })
    })
})
