import React, { useState, useEffect, useRef } from 'react';
import PTLOpreatoreTable from "../../components/PTLOpreator/PTLOpreatoreTable";
import { FaEdit } from "react-icons/fa";
import { FaFileExcel } from "react-icons/fa";
import CustomDialog from "../../components/Com_Component/CustomDialog";
import { commonHandleAction, handleSuccessCommon, handleErrorCommon } from "../../components/Com_Component/commonHandleAction ";
import { ThemeProvider } from '@mui/material/styles';
import ComTextFiled from '../../components/Com_Component/ComTextFiled'; // adjust path if needed
import TextFiledTheme from '../../components/Com_Component/TextFiledTheme'; // adjust path if needed
import { Autocomplete, TextField } from "@mui/material";
import { fetchPTLBoard, fetchRoleScreen, savePTLSubmit, saveRole, saveScreenAsign, updateRole } from '../../Services/Services_09';
import "./RoleM.css"
import { tr } from 'date-fns/locale';
import { fetchScreenName, fetchUserRole } from '../../Services/Services';
import CommonDataTable from '../../components/Com_Component/CommonDataTable';
import { generateColumns } from '../../components/Com_Component/generateColumns'; // make sure this import is correct
// import * as XLSX from "xlsx";
import { checkUserValid } from "../../components/Com_Component/userUtils";
import ExcelJS from 'exceljs';
import { Snackbar, Alert } from "@mui/material";
const Role = () => {


    const [formData, setFormData] = useState({
        userrole: "",
    })
    const [openMsg, setOpenMsg] = useState(false);
    const [formData7, setFormData7] = useState({
        asignUserrole: "",
        screenNameSelect: ""
    })
    const [formErrors, setFormErrors] = useState({});
    const [showErrorPopup, setShowErrorPopup] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [showSuccessPopup, setShowSuccessPopup] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [roleCreation, setAoleCreation] = useState(false);
    const [assignScreen, setAssignScreen] = useState(true);
    const [addRole, setAddRole] = useState(true)
    const [submitButton, setSubmitButton] = useState(true)
    const [userRoleData, setUserRoleData] = useState([]);
    const [screenName, setScreenName] = useState([]);
    const [loading, setLoading] = useState(false);
    const [roleData, setRoleData] = useState(false);
    const [totalRows, setTotalRows] = useState(0);
    const [perPage, setPerPage] = useState(20);
    const [searchText, setSearchText] = useState("");
    const [page, setPage] = useState(1);
    const [downloadDone, setDownloadDone] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(null);
    const [roleAndScreen, setRoleAndScreenName] = useState([]);
    const [updateButton, setUpdateButton] = useState(false);
    // Guards against double clicks / duplicate API calls while a request is in flight
    const [isSubmitting, setIsSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const startSubmit = () => {
        if (submittingRef.current) return false;
        submittingRef.current = true;
        setIsSubmitting(true);
        return true;
    };
    const endSubmit = () => {
        submittingRef.current = false;
        setIsSubmitting(false);
    };
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData({ ...formData, [name]: value });
    };



    const valiDate = () => {
        const errors = {};
        let isValid = true;

        // Validate main role
        if (!formData7.asignUserrole) {
            errors.userrole = "Please Enter userrole";
            isValid = false;
        }

        // Validate screen assignment
        if (assignScreen) {
            if (!formData7.screenNameSelect || formData7.screenNameSelect.length === 0) {
                errors.screenNameSelect = "Please Enter screenName";
                isValid = false;
            }

            if (!formData7.asignUserrole) {
                errors.asignUserrole = "Please Enter userrole";
                isValid = false;
            }
        }

        setFormErrors(errors);
        return isValid;
    };

    const creationvaliDate = () => {
        const errors = {};
        let isValid = true;

        if (!formData.userrole) {
            errors.userrole = "Please Enter userrole";
            isValid = false;
        }
        setFormErrors(errors);
        return isValid;
    };



    const handleCreate = async () => {
        if (submittingRef.current) return;
        if (!creationvaliDate()) return;
        // const createdby = sessionStorage.getItem("userName") || "System";
        const createdby = localStorage.getItem("userName");
        const updatedFormData = { ...formData, createdby };
        const createdRole = (formData.userrole || "").trim().toLowerCase();

        if (!startSubmit()) return;
        try {
            await saveRole(updatedFormData);
            setSuccessMessage("Role Created Successfully");
            setShowSuccessPopup(true);
            setFormData({
                userrole: "",
            });

            // Re-fetch roles so the new role is available in the dropdown immediately
            const roles = await fetchUserRoleData();

            // Navigate to the User Role & Screen Name selection view
            setAoleCreation(false);
            setAssignScreen(true);
            setAddRole(true);
            setSubmitButton(true);
            setUpdateButton(false);
            setFormErrors({});

            // Pre-select the newly created role (only if it exists in the refreshed list)
            const newRole = Array.isArray(roles)
                ? roles.find(r => typeof r === "string" && r.trim().toLowerCase() === createdRole)
                : null;
            setFormData7({
                asignUserrole: newRole || "",
                screenNameSelect: []
            });
        } catch (error) {
            if (error.response) {
                const message =
                    error.response.status === 409
                        ? "Role already exists"
                        : "Something went wrong";
                setErrorMessage(message);
            } else {
                setErrorMessage("Network error, please try again");
            }
            setShowErrorPopup(true);
        } finally {
            endSubmit();
        }

    }

    const fetchUserRoleData = async () => {
        setLoading(true);
        try {
            const response = await fetchUserRole(); // make sure this is imported correctly
            setUserRoleData(response.data);
            return response.data;
        } catch (error) {
            console.error("Error fetching user roles", error);
        } finally {
            setLoading(false);
        }
    };
    const fetchScreen = async () => {
        setLoading(true);
        try {
            const response = await fetchScreenName(); // make sure this is imported correctly
            setScreenName(response.data);
        } catch (error) {
            console.error("Error fetching user roles", error);
        } finally {
            setLoading(false);
        }
    };

    const fetchRoleAndScreen = async () => {
        try {
            const response = await fetchRoleScreen(); // your API call
            if (response && response.data) {
                const tableData = (response.data?.data || []).map(item => ({
                    userrole: item.userrole || "-",
                    screenName: (item.screenNameSelect || []).join(", ") || "-"
                }));
                setRoleAndScreenName(tableData);
                setTotalRows(tableData.length);
            } else {
                setRoleAndScreenName([]);
                setTotalRows(0);
            }
        } catch (error) {
            console.error("Error fetching user roles", error);
        }
    };
    // console.log("roleAndScreen", roleAndScreen)

    useEffect(() => {
        const validate = async () => {
            const isValid = await checkUserValid();
            if (!isValid) {
                setOpenMsg(true);
                setTimeout(() => {
                    window.location.href = "/";
                }, 1000);
            }
        };
        validate();
        fetchUserRoleData();
        fetchScreen();
        fetchRoleAndScreen();
    }, []);

    const handleRole = () => {
        setAoleCreation(true)
        setAssignScreen(false)
        setAddRole(false);
        setSubmitButton(false);
        setUpdateButton(false);
        setFormErrors({});

    }
    const clear = () => {
        setAoleCreation(false)
        setAssignScreen(true)
        setAddRole(true);
        setSubmitButton(true)
        setUpdateButton(false)
        setFormErrors({})
        setFormData7({
            asignUserrole: "",
            screenNameSelect: []
        })
        setFormData({
            userrole: "",
        })
    }
    const handleSubmit = async () => {
        if (submittingRef.current) return;
        if (!valiDate()) return; // ✅ validate first

        // console.log("formdaata7", formData7);
        // const createdby = sessionStorage.getItem("userName") || "System";
        const createdby = localStorage.getItem("userName") || "System";
// console.log("createdby", createdby);
        const updatedFormData = {
            ...formData7,
            createdby,
            userrole: formData7.asignUserrole
        };

        if (!startSubmit()) return;
        try {
            const response = await saveScreenAsign(updatedFormData);
            setSuccessMessage(response.data.message);
            setShowSuccessPopup(true);
            await fetchRoleAndScreen();

            setFormData({
                userrole: "",
            });
            setFormData7({
                asignUserrole: "",
                screenNameSelect: []
            })
            setFormErrors({});

        } catch (error) {
            if (error.response) {
                const message =
                    error.response.status === 409
                        ? "Role already exists"
                        : "Something went wrong";
                setErrorMessage(message);
            } else {
                setErrorMessage("Network error, please try again");
            }
            setShowErrorPopup(true);
        } finally {
            endSubmit();
        }
    };


    const fields = [
        "Role_Edit",
        "userrole",
        "screenName",

    ];
    const handleEditClick = (row) => {
        setSubmitButton(false);
        setAddRole(false);
        setUpdateButton(true)
        setFormData7({
            asignUserrole: row.userrole,
            screenNameSelect: Array.isArray(row.screenName)
                ? row.screenName
                : (row.screenName ? row.screenName.split(",") : []), // 👈 use split to make array
        });
    };

    const customConfig = {
        Role_Edit: { label: "Edit" },
        userrole: { label: "User Role", width: "120px" },
        screenName: {
            label: "Screen Name",
            width: "300px",
            wrap: true,
            style: { whiteSpace: "pre-line" }
        },
    };

    //     const columns = React.useMemo(
    //   () =>
    //     generateColumns({
    //       fields,
    //       customConfig,
    //       customCellRenderers: {
    //         Role_Edit: (row) => (
    //           <button className="edit-button" onClick={() => handleEditClick(row)}>
    //             <FaEdit />
    //           </button>
    //         ),
    //         screenNameSelect: (row) => (
    //           <div>
    //             {row.screenNameSelect?.map((screen, i) => (
    //               <div key={i}>{screen}</div>
    //             ))}
    //           </div>
    //         ),
    //       },
    //     }),
    //   [fields, customConfig, handleEditClick]
    // );
    const columns = React.useMemo(
        () =>
            generateColumns({
                fields,
                customConfig,
                customCellRenderers: {
                    Role_Edit: (row) => (
                        <button className="edit-button" style={{ marginLeft: '10px' }} onClick={() => handleEditClick(row)}>
                            <FaEdit />
                        </button>
                    ),
                    // Render screenName as separate lines
                    screenName: (row) => (
                        <div>
                            {row.screenName
                                ? row.screenName.split(",").map((item, i) => (
                                    <div key={i}>{item.trim()}</div>
                                ))
                                : "-"}
                        </div>
                    ),
                    // If you have other fields that may have comma-separated values
                    userrole: (row) => (
                        <div>
                            {row.userrole
                                ? row.userrole.split(",").map((item, i) => (
                                    <div key={i}>{item.trim()}</div>
                                ))
                                : "-"}
                        </div>
                    ),
                },
            }),
        [fields, customConfig, handleEditClick]
    );


    const handleUpdate = () => {
        //    if (!valiDate()) return;
        if (!startSubmit()) return;
        setLoading(true);
        // const modifiedby = sessionStorage.getItem('userName') || "System";
              const modifiedby = localStorage.getItem('userName') || "System";
// console.log("modifiedby", modifiedby);
        const updateFormData = {
            ...formData7,
            userrole: formData7.asignUserrole,

            modifiedby
        };

        updateRole(updateFormData)
            .then((response) => {
                setSuccessMessage(response.data.message);
                setShowSuccessPopup(true);
                fetchUserRoleData();
                fetchScreen();
                fetchRoleAndScreen();
                setFormData7({
                    asignUserrole: "",
                    screenNameSelect: ""
                })
            }).catch((error) => {
                setLoading(false);
                if (error.response) {
                    if (error.response.status === 409) {
                        setErrorMessage(error.response.data.message);
                        setShowErrorPopup(true);
                    }
                } else {
                    setErrorMessage("Network error, please try again");
                    setShowErrorPopup(true);
                }
            }).finally(() => {
                setLoading(false);
                endSubmit();
            });
    }



    // Filtered data based on search
    const filteredData = roleAndScreen.filter((row) => {
        const search = searchText.toLowerCase();
        return (
            (row.userrole && row.userrole.toLowerCase().includes(search)) ||
            (row.screenName && row.screenName.toLowerCase().includes(search))
        );
    });

    // const filteredRole = roleAndScreen.filter(v =>
    //         v.userrole?.toLowerCase().includes(searchText.toLowerCase()) ||
    //         v.screenNameSelect?.toLowerCase().includes(searchText.toLowerCase()) 


    //     );
    //  const exportToExcel = (searchText = "") => {
    //         if (searchText && searchText.trim() !== "") {
    //             if (!Array.isArray(vendorMaster) || filteredData.length === 0) {
    //                 return;
    //             }
    //             const sheet = XLSX.utils.json_to_sheet(filteredData);
    //             const workbook = XLSX.utils.book_new();
    //             XLSX.utils.book_append_sheet(workbook, sheet, "Role");
    //             XLSX.writeFile(workbook, "RoleMaster.xlsx");

    //         } else {
    //             if (!Array.isArray(roleAndScreen) || roleAndScreen.length === 0) {
    //                 // console.warn("No data to export.");
    //                 return;
    //             }
    //             const sheet = XLSX.utils.json_to_sheet(roleAndScreen);
    //             const workbook = XLSX.utils.book_new();
    //             XLSX.utils.book_append_sheet(workbook, sheet, "Vendors");
    //             XLSX.writeFile(workbook, "RoleMaster.xlsx");
    //         }

    //     };


    const exportToExcel = async (searchText = "") => {
        const data = searchText?.trim() !== "" ? filteredData : roleAndScreen;
        if (!Array.isArray(data) || data.length === 0) return;

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('RoleMaster');

        // Add header row
        const headers = Object.keys(data[0]);
        const headerRow = sheet.addRow(headers);

        // Style header
        headerRow.eachCell(cell => {
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF0000FF' } // Blue
            };
            cell.font = { color: { argb: 'FFFFFFFF' }, bold: true }; // White text
        });

        // Add data rows
        data.forEach(item => {
            sheet.addRow(Object.values(item));
        });

        // Save file
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'RoleMaster.xlsx';
        link.click();
    };
    return (
        <div className='COMCssContainer'>
            <div className='ComCssInput RoleScreenInput'>
                <div className='ComCssFiledName RoleScreenHeader'>
                    <h5>RoleMaster</h5>
                    <span className='RoleScreenSubTitle'>
                        {roleCreation ? "Role Creation" : "User Role & Screen Mapping"}
                    </span>
                </div>
                <div className={`RoleFieldGrid ${roleCreation ? 'RoleFieldGridSingle' : ''}`}>

                    <ThemeProvider theme={TextFiledTheme}>
                        {roleCreation &&
                            <TextField
                                id="outlined-basic"
                                label="User Role"
                                variant="outlined"
                                name="userrole"
                                value={formData.userrole}
                                onChange={handleChange}
                                error={Boolean(formErrors.userrole)}
                                helperText={formErrors.userrole}
                                size="small"
                                fullWidth
                                autoFocus
                            />
                        }
                        {assignScreen &&
                            <Autocomplete
                                size="small"
                                fullWidth
                                options={userRoleData}
                                getOptionLabel={(option) => option}
                                value={formData7.asignUserrole || null}
                                onChange={(event, newValue) =>
                                    setFormData7((prev) => ({ ...prev, asignUserrole: newValue || null }))
                                }
                                // disableClearable={false}
                                // clearOnEscape
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="User Role"
                                        name="asignUserrole"
                                        error={Boolean(formErrors.asignUserrole)}
                                        helperText={formErrors.asignUserrole}
                                        variant="outlined"
                                        size="small"
                                    />
                                )}
                            />



                        }
                        {assignScreen &&
                            <Autocomplete
                                multiple
                                size="small"
                                fullWidth
                                options={screenName}
                                getOptionLabel={(option) => option}
                                value={formData7.screenNameSelect || []}
                                onChange={(event, newValue) =>
                                    setFormData7({ ...formData7, screenNameSelect: newValue || [] })
                                }
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Screen Name"
                                        variant="outlined"
                                        error={Boolean(formErrors.screenNameSelect)}
                                        helperText={formErrors.screenNameSelect}
                                        size="small"
                                    />
                                )}
                            />

                        }
                    </ThemeProvider>
                </div>
                <div className='ComCssButton9 RoleActionRow'>
                    {addRole && <button type="button" style={{ backgroundColor: 'orange' }} onClick={handleRole} disabled={isSubmitting}>Add Role</button>}
                    {roleCreation && <button type="button" style={{ backgroundColor: 'green' }} onClick={handleCreate} disabled={isSubmitting}>{isSubmitting ? "Creating..." : "Create"}</button>}
                    <button type="button" style={{ backgroundColor: 'blue' }} onClick={clear} disabled={isSubmitting}>Clear</button>
                    {submitButton && <button type="button" style={{ backgroundColor: 'green' }} onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? "Submitting..." : "Submit"}</button>}
                    {/* {handleUpdateButton && <button style={{ backgroundColor: 'orange' }} onClick={(e) => handleUpdate(e, formData.id)}>Update</button>} */}
                    {updateButton && <button type="button" style={{ backgroundColor: 'orange' }} onClick={handleUpdate} disabled={isSubmitting}>{isSubmitting ? "Updating..." : "Update"}</button>}
                </div>
            </div>
            <div className='ComCssTable RoleTableSection'>
                <h5 className='ComCssTableName'>Roles & Screens</h5>
                <div className="RoleTableToolbar">
                    <button className="btn btn-success" onClick={() => exportToExcel(searchText)}  >
                        <FaFileExcel /> Export
                    </button>
                    <div className="RoleSearchBox">
                        <input type="text" className="form-control" style={{ height: "30px", paddingRight: "30px" }} placeholder="Search..." value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                        />
                        {searchText && (
                            <span
                                onClick={() => setSearchText("")}
                                style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", cursor: "pointer", color: "#aaa", fontWeight: "bold" }} >
                                ✖
                            </span>
                        )}
                    </div>
                </div>

                <CommonDataTable
                    columns={columns}
                    data={filteredData}
                    page={page}
                    perPage={perPage}
                    totalRows={filteredData.length}
                    loading={loading}
                    onPageChange={setPage}
                    onPerPageChange={setPerPage}
                />
            </div>

            <CustomDialog
                open={showSuccessPopup}
                onClose={() => setShowSuccessPopup(false)}
                title="Success"
                message={successMessage}
                severity="success"
                color="primary"
            />
            <CustomDialog
                open={showErrorPopup}
                onClose={() => setShowErrorPopup(false)}
                title="Error"
                message={errorMessage}
                severity="error"
                color="secondary"
            />
            <Snackbar
                open={openMsg}
                autoHideDuration={10000}
                onClose={() => setOpenMsg(false)}
                anchorOrigin={{ vertical: "top", horizontal: "right" }}
            >
                <Alert severity="error" variant="filled">
                    Session expired or invalid
                </Alert>
            </Snackbar>
        </div>


    )
}

export default Role