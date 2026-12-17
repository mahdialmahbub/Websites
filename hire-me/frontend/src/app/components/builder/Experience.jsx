"use client";

import React from "react";
import { Input } from "../Input";
import Checkbox from "../Checkbox";
import { Textarea } from "../Textarea";
import AiEnhanceButton from "./AiEnhanceButton";
import EntryList from "./EntryList";
import { useSection } from "./useSection";
import { LIMITS } from "@/resume/validation";
import DateInput from "./DateInput";

const L = LIMITS.workExperience;

const Experience = () => {
  const {
    value: items,
    dispatch,
    actions,
    field,
    errors,
    sectionError,
  } = useSection("workExperience");
  const { updateItem } = actions;

  return (
    <EntryList
      section="workExperience"
      items={items}
      max={L.max}
      dispatch={dispatch}
      errors={errors}
      sectionError={sectionError}
      renderEntry={(item) => {
        const setValue = (key) => (value) =>
          dispatch(
            updateItem({
              section: "workExperience",
              id: item.id,
              field: key,
              value,
            }),
          );
        const set = (key) => (event) => setValue(key)(event.target.value);
        const f = (key) => field(`${item.id}.${key}`);
        return (
          <>
            <Input
              label="Company Name"
              placeholder="e.g. Google LLC"
              requiredLabel
              maxLength={L.companyName}
              value={item.companyName}
              onChange={set("companyName")}
              {...f("companyName")}
            />
            <Input
              label="Job Title"
              placeholder="e.g. Senior UI/UX Designer"
              requiredLabel
              maxLength={L.jobTitle}
              value={item.jobTitle}
              onChange={set("jobTitle")}
              {...f("jobTitle")}
            />
            <Input
              label="Employee Type"
              placeholder="e.g. Full-time"
              maxLength={L.employeeType}
              value={item.employeeType}
              onChange={set("employeeType")}
              {...f("employeeType")}
            />
            <Input
              label="Location"
              placeholder="e.g. Dhaka, Bangladesh."
              maxLength={L.location}
              value={item.location}
              onChange={set("location")}
              {...f("location")}
            />
            <div className="flex flex-wrap gap-space-4 *:flex-1 *:min-w-57.5">
              <div className="flex flex-col gap-space-4">
                <div className="flex max-sm:flex-col gap-space-4 *:flex-1">
                  <div>
                    <DateInput
                      label="Start Date"
                      precision="month"
                      value={item.startDate}
                      onChange={setValue("startDate")}
                      {...f("startDate")}
                    />
                    <div className="flex items-center gap-space-0 mt-space-4">
                      <Checkbox
                        label="Currently Working Here"
                        checked={item.currentlyWorking}
                        onChange={(event) =>
                          setValue("currentlyWorking")(event.target.checked)
                        }
                      />
                    </div>
                  </div>
                  <DateInput
                    label="End Date"
                    precision="month"
                    disabled={item.currentlyWorking}
                    min={item.startDate || undefined}
                    value={item.currentlyWorking ? "" : item.endDate}
                    onChange={setValue("endDate")}
                    {...f("endDate")}
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-space-2">
              <Textarea
                label="Job Description"
                placeholder={
                  "Led a team of 5 designers and improved website conversion by 20% ..."
                }
                maxLength={L.jobDescription}
                value={item.jobDescription}
                onChange={set("jobDescription")}
                {...f("jobDescription")}
              />
              <AiEnhanceButton
                section="workExperience"
                itemId={item.id}
                field="jobDescription"
              />
            </div>
          </>
        );
      }}
    />
  );
};

export default Experience;
